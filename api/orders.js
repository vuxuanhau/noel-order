import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { PayOS } from "@payos/node";

const PACKAGES = {
  "5_man": 20000,
  "8_man": 29000,
};

function getSiteUrl(req) {
  const configured = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  const {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    PAYOS_CLIENT_ID,
    PAYOS_API_KEY,
    PAYOS_CHECKSUM_KEY,
  } = process.env;

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: "Thiếu khóa Supabase trên Vercel." });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // GET: Kiểm tra trạng thái đơn (?code=...) hoặc lấy dữ liệu game (?slug=...)
  if (req.method === "GET") {
    const code = req.query?.code;
    const slug = req.query?.slug;

    if (slug) {
      const { data, error } = await supabase
        .from("game_orders")
        .select("slug, variant, status, answers")
        .eq("slug", String(slug))
        .maybeSingle();

      if (error || !data) {
        return res.status(404).json({ error: "Không tìm thấy link game này." });
      }

      return res.status(200).json({
        slug: data.slug,
        variant: data.variant,
        status: data.status,
        answers: data.status === "ready" ? data.answers : null,
      });
    }

    if (code) {
      const orderCode = Number(code);
      if (!Number.isFinite(orderCode)) {
        return res.status(400).json({ error: "Mã đơn không hợp lệ." });
      }

      const { data, error } = await supabase
        .from("game_orders")
        .select("order_code, slug, variant, amount, status")
        .eq("order_code", orderCode)
        .maybeSingle();

      if (error || !data) {
        return res.status(404).json({ error: "Không tìm thấy đơn hàng." });
      }

      const siteUrl = getSiteUrl(req);
      return res.status(200).json({
        orderCode: data.order_code,
        slug: data.slug,
        variant: data.variant,
        amount: data.amount,
        status: data.status,
        playUrl: data.status === "ready" ? `${siteUrl}/play/${data.slug}` : null,
      });
    }

    return res.status(400).json({ error: "Thiếu mã code hoặc slug." });
  }

  // POST: Tạo đơn mới + tải ảnh lên customer-photos + tạo QR PayOS
  if (req.method === "POST") {
    if (!PAYOS_CLIENT_ID || !PAYOS_API_KEY || !PAYOS_CHECKSUM_KEY) {
      return res.status(500).json({ error: "Thiếu 3 khóa PayOS trên Vercel." });
    }

    try {
      const body =
        typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {};

      const packageId = PACKAGES[body.packageId] ? body.packageId : "8_man";
      const variant =
        body.variant === "nu-tang-nam" ? "nu-tang-nam" : "nam-tang-nu";

      const testAmount = Number(process.env.TEST_AMOUNT);
      const amount =
        Number.isFinite(testAmount) && testAmount >= 2000
          ? testAmount
          : PACKAGES[packageId];

      const orderCode = Number(
        `${Math.floor(Date.now() / 1000)}${Math.floor(100 + Math.random() * 900)}`
      );
      const slug = `noel-${crypto.randomBytes(4).toString("hex")}`;

      const answers =
        body.answers && typeof body.answers === "object"
          ? { ...body.answers, packageId }
          : { packageId };

      // Tải ảnh đôi lên bucket customer-photos (nếu khách có chọn ảnh)
      if (
        typeof body.photoData === "string" &&
        body.photoData.startsWith("data:image/")
      ) {
        const match = body.photoData.match(
          /^data:(image\/(jpeg|jpg|png|webp));base64,(.+)$/
        );
        if (match) {
          const contentType =
            match[1] === "image/jpg" ? "image/jpeg" : match[1];
          const ext =
            contentType === "image/png"
              ? "png"
              : contentType === "image/webp"
              ? "webp"
              : "jpg";
          const buffer = Buffer.from(match[3], "base64");
          const filePath = `${slug}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from("customer-photos")
            .upload(filePath, buffer, { contentType, upsert: true });

          if (uploadErr) {
            return res
              .status(500)
              .json({ error: "Lỗi tải ảnh: " + uploadErr.message });
          }

          const { data: pub } = supabase.storage
            .from("customer-photos")
            .getPublicUrl(filePath);
          answers.photoUrl = pub.publicUrl;
        }
      }

      const { error: insertErr } = await supabase.from("game_orders").insert({
        order_code: orderCode,
        slug,
        variant,
        amount,
        answers,
        status: "pending",
      });

      if (insertErr) {
        return res
          .status(500)
          .json({ error: "Lỗi lưu đơn: " + insertErr.message });
      }

      const payos = new PayOS({
        clientId: PAYOS_CLIENT_ID,
        apiKey: PAYOS_API_KEY,
        checksumKey: PAYOS_CHECKSUM_KEY,
      });

      const siteUrl = getSiteUrl(req);
      let paymentLink;
      try {
        paymentLink = await payos.paymentRequests.create({
          orderCode,
          amount,
          description: `NOEL${String(orderCode).slice(-8)}`,
          returnUrl: `${siteUrl}/?order=${orderCode}`,
          cancelUrl: `${siteUrl}/?order=${orderCode}`,
        });
      } catch (payosErr) {
        await supabase
          .from("game_orders")
          .delete()
          .eq("order_code", orderCode);
        return res
          .status(502)
          .json({ error: "Lỗi tạo QR PayOS: " + payosErr.message });
      }

      return res.status(200).json({
        orderCode,
        slug,
        variant,
        amount,
        status: "pending",
        qrCode: paymentLink.qrCode,
        checkoutUrl: paymentLink.checkoutUrl,
        accountNumber: paymentLink.accountNumber,
        accountName: paymentLink.accountName,
        bin: paymentLink.bin,
        description: paymentLink.description,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Lỗi hệ thống." });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
