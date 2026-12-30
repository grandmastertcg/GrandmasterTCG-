import { companyEmailFooter } from "@/lib/company";

export type BrandedEmail = { subject: string; text: string; html: string };

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3110";

function html(title: string, body: string, href: string) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#0B0D10;color:#F5F5F5;font-family:Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:24px"><p style="color:#D4AF37;font-weight:700;letter-spacing:.04em">GRANDMASTERTCG</p><h1 style="font-size:24px">${title}</h1><p style="line-height:1.5">${body}</p><p><a href="${href}" style="color:#0B0D10;background:#D4AF37;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:700">Open your account</a></p><p style="color:#F3E6C0">${companyEmailFooter().replace(/\n/g, "<br>")}</p></div></body></html>`;
}

export function brandedNotice(input: { subject: string; body: string; href: string }): BrandedEmail {
  const link = input.href.startsWith("http") ? input.href : `${SITE}${input.href}`;
  return {
    subject: input.subject,
    text: `${input.body}\n\n${link}\n\n${companyEmailFooter()}`,
    html: html(input.subject, input.body, link)
  };
}
