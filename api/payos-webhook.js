import { createClient } from "@supabase/supabase-js";
import { PayOS } from "@payos/node";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).json({ ok: true, message: "PayOS webhook ready" });
  }

  const {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    PAYOS_CLIENT_ID,
    PAYOS_API_KEY,
    PAYOS_CHECKSUM_KEY,
  } = process.env;

  if (
    !SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !PAYOS_CLIENT_ID ||
    !PAYOS_API_KEY ||
    !PAYOS_CHECKSUM_KEY
  ) {
    return res.status(500).json({ error: "Thiếu biến môi trường trên Vercel." });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const payos = new PayOS({
      clientId: PAYOS_CLIENT_ID,
      apiKey: PAYOS_API_KEY,
      checksumKey: PAYOS_CHECKSUM_KEY,
    });

    // Xác thực chữ ký chính chủ từ PayOS
    const data = await payos.webhooks.verify(body);

    // Bỏ qua nếu giao dịch không thành công hoặc là ping không có orderCode
    if (!data?.orderCode || (data.code && data.code !== "00") || body.success === false) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    const orderCode = Number(data.orderCode);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: order } = await supabase
      .from("game_orders")
      .select("order_code, amount, status")
      .eq("order_code", orderCode)
      .maybeSingle();

    // Không tìm thấy đơn (vd PayOS gửi đơn test mẫu orderCode=123) -> vẫn trả 200
    if (!order) {
      return res.status(200).json({ ok: true, matched: false });
    }

    // Chống xử lý trùng nếu đơn đã mở khóa rồi
    if (order.status === "ready") {
      return res.status(200).json({ ok: true, already: true });
    }

    // Kiểm tra khách đã chuyển đủ tiền chưa
    if (typeof data.amount === "number" && data.amount < Number(order.amount)) {
      return res.status(200).json({ ok: true, underpaid: true });
    }

    const { error: updateErr } = await supabase
      .from("game_orders")
      .update({ status: "ready" })
      .eq("order_code", orderCode);

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    return res.status(200).json({ ok: true, unlocked: true });
  } catch (err) {
    return res.status(400).json({ error: "Invalid webhook: " + (err.message || "") });
  }
}