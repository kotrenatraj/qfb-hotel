# QFB Hotel enquiry API

A small Netlify Function that receives enquiries from qfbhotel.com, checks them
(invisible Cloudflare Turnstile, field checks, repeat and per-guest limits) and
only then sends the email through EmailJS with the private key.

- Netlify project: `qfb-hotel-enquiry`, linked to this repository with base directory `api`.
- Endpoint: `https://qfb-hotel-enquiry.netlify.app/api/enquiry`
- Secrets (Netlify environment variables, never in this repository):
  `EMAILJS_PRIVATE_KEY`, `TURNSTILE_SECRET`.
- The website turns it on through `ENQUIRY_SERVER` in `script.js`.
