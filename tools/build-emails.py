#!/usr/bin/env python3
"""Generate the Aura Running emails.

Run from the repo root:  python3 tools/build-emails.py

Writes review-service/templates/*.html (sent by the review service through
Resend, never edit by hand) and design/emails/delivered.liquid (Shopify's
Delivered notification, pasted by hand into Settings > Notifications >
Shipping updates > Delivered, because the Admin API does not expose
notification templates).

An email client gives you almost none of the brand layer, so the shell is
tables at 600px with every rule inline. The style block carries only the
mobile media query and the colour-scheme guard.
"""

import pathlib

OUT = pathlib.Path("design/emails")
SERVICE_OUT = pathlib.Path("review-service/templates")

# The site's own palette, no brown: white header, full-bleed hero photograph,
# neutral grey page (the theme's --muted), true black text and buttons, EB Garamond italic for the statement, Inter for everything else, one warm
# sand accent (the theme's --accent) for stars and the discount code.
INK = "#000000"
INK_500 = "#666666"
INK_300 = "#999999"
PAPER = "#ffffff"
SURFACE_100 = "#f0efed"
LINE = "#e5e5e5"
EARTH = "#000000"
SAND = "#000000"

SANS = "Inter, Helvetica, Arial, sans-serif"
MONO = "Inter, Helvetica, Arial, sans-serif"
SERIF = "'EB Garamond', Garamond, Georgia, 'Times New Roman', serif"

SHOP = "https://aura-running.com"
BRAND_LINE = "Anti-chafe balm for long distance runners."
LOGO_W, LOGO_H = 220, 36
# Hosted on Shopify's CDN, never attached. An inline (cid) attachment shows
# twice in Apple Mail: once in place and again as a file under the footer.
LOGO = "https://cdn.shopify.com/s/files/1/0800/3577/4722/files/email-aura-logo.png?v=1797359736&width=440"

SOCIAL = {
    "Instagram": "https://www.instagram.com/aura__running/",
    "TikTok": "https://www.tiktok.com/@aurarrunning",
}

STAR_ROW_CELLS = 5


def wordmark(service=False, hero=None):
    """The logo, and set type behind it. Outlook and Gmail's images-off mode
    block an image by default, and the one thing that should survive that is
    who the email is from, so the alt text is styled to read as the wordmark
    when the picture is not there."""
    alt_style = f"font-family:{SANS};font-size:20px;line-height:24px;font-weight:700;letter-spacing:0.08em;color:{INK};"

    def img(src):
        return (
            f'<img src="{src}" width="{LOGO_W}" height="{LOGO_H}" alt="AURA RUNNING" '
            f'style="display:block;width:{LOGO_W}px;height:{LOGO_H}px;border:0;outline:none;{alt_style}">'
        )

    text = f'<span style="{alt_style}">AURA RUNNING</span>'
    inner = img(LOGO)
    return f"""
          <tr>
            <td align="center" bgcolor="#ffffff" style="background-color:#ffffff;padding:22px 24px;">
              <a href="{SHOP}" style="text-decoration:none;color:{INK};">{inner}</a>
            </td>
          </tr>""" + (f"""
          <tr>
            <td style="padding:0;font-size:0;line-height:0;">
              <a href="{SHOP}"><img src="{hero}&width=1200&height=640&crop=center" width="600" height="320" alt="Aura Running" style="display:block;width:100%;height:auto;border:0;outline:none;"></a>
            </td>
          </tr>""" if hero else "")




FILES = "https://cdn.shopify.com/s/files/1/0800/3577/4722/files/"
# A different photograph for each email, all from Shopify Files, so the
# sequence reads as a set rather than one picture sent nine times.
IMG = {
    "desert_runner": FILES + "runner-aura-anti-chafing.jpg?v=1787003302",
    "balm_in_hand": FILES + "benefit-one-application.jpg?v=1786732831",
    "balm_on_skin": FILES + "benefit-skin-conditioning.jpg?v=1786732830",
    "stride_close": FILES + "benefit-friction-control.jpg?v=1786732830",
    "stride_blur": FILES + "pillar-presence-runner-motion.jpg?v=1774639679",
    "desert_sock": FILES + "pillar-protection-runner-sock-desert.jpg?v=1774639679",
    "open_road": FILES + "weekly-mileage-hero.jpg?v=1774639704",
    "trail_feet": FILES + "trail-running-socks-hero.jpg?v=1774639704",
    "mountain_pair": FILES + "100-mile-blister-prevention-hero.jpg?v=1774639709",
    "dolomites": FILES + "dolomites-runner-rear-view.jpg?v=1789173948",
    "race_pack": FILES + "marathon-runners-motion.png?v=1774639709",
}
# The four review asks share one template; each step names its own photo.
REVIEW_PHOTOS = {k: IMG[v] + "&width=1200&height=500&crop=center" for k, v in
                 {"review1": "trail_feet", "review2": "mountain_pair", "review3": "dolomites", "review4": "race_pack"}.items()}


PRODUCTS = [
    ("Aura Full", "aura-full", "The natural lanolin barrier for marathon distance.", "$34", FILES + "email-aura-full.jpg?v=1797358935", "Shop Aura Full"),
    ("Aura Ultra", "aura-ultra", "Petrolatum barrier for ultra distance and extreme heat.", "$39", FILES + "email-aura-ultra.jpg?v=1797358935", "Join the waitlist"),
    ("Aura Recovery", "aura-recovery", "Ceramide cream for the hour after the run.", "$34", FILES + "email-aura-recovery.jpg?v=1797358935", "Join the waitlist"),
]


def product_trio(top=44):
    """The routine: three cards, one per formula. Aura Full is the one in
    stock at the time of writing; the other two say Join the waitlist, which
    is what the product page says, so the email never promises what the shop
    cannot ship."""
    def card(item, pad):
        name, handle, line, price, img, cta = item
        return (
            f'<td width="33%" valign="top" style="width:33%;padding:{pad};">'
            f'<a href="{SHOP}/products/{handle}" style="text-decoration:none;"><img src="{img}" width="168" height="168" alt="{name}" '
            'style="display:block;width:100%;height:auto;border:0;outline:none;"></a>'
            f'<div style="padding-top:12px;font-family:{SANS};font-size:15px;line-height:20px;color:{INK};">{name}</div>'
            f'<div style="padding-top:4px;font-family:{SANS};font-size:12px;line-height:17px;color:{INK_500};">{line}</div>'
            f'<div style="padding-top:8px;font-family:{SANS};font-size:13px;line-height:18px;color:{INK};">{price}</div>'
            f'<div style="padding-top:8px;font-family:{SANS};font-size:11px;line-height:14px;letter-spacing:0.1em;text-transform:uppercase;">'
            f'<a href="{SHOP}/products/{handle}" style="color:{INK};text-decoration:underline;">{cta}</a></div></td>'
        )
    cells = card(PRODUCTS[0], "0 8px 0 0") + card(PRODUCTS[1], "0 4px") + card(PRODUCTS[2], "0 0 0 8px")
    return f"""
          <tr><td style="padding:{top}px 24px 0;"><div style="height:1px;line-height:1px;font-size:0;background-color:{LINE};">&nbsp;</div></td></tr>
          <tr>
            <td style="padding:32px 24px 0;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">Build the routine</td>
          </tr>
          <tr>
            <td style="padding:10px 24px 0;font-family:{SERIF};font-size:30px;line-height:34px;font-style:italic;color:{INK};">Three formulas, one job.</td>
          </tr>
          <tr>
            <td style="padding:20px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                <tr>{cells}</tr>
              </table>
            </td>
          </tr>"""


def steps(top=32):
    rows = "".join(
        f'<tr><td width="28" valign="top" style="width:28px;padding:0 0 14px;font-family:{SERIF};font-size:22px;line-height:24px;font-style:italic;color:{INK};">{n}</td>'
        f'<td valign="top" style="padding:0 0 14px;font-family:{SANS};font-size:14px;line-height:21px;color:{INK};">{t}</td></tr>'
        for n, t in (
            ("1", "Warm a pea-sized amount between your fingers."),
            ("2", "Apply to thighs, underarms, feet or wherever skin meets skin."),
            ("3", "Go. One application is built to last the long run."),
        )
    )
    return f"""
          <tr>
            <td style="padding:{top}px 24px 0;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">Before your next run</td>
          </tr>
          <tr>
            <td style="padding:16px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">{rows}</table>
            </td>
          </tr>"""


def photo_wide(src, top=32, crop=True):
    src = f"{src}&width=1200&height=500&crop=center" if crop else src
    return f"""
          <tr>
            <td style="padding:{top}px 0 0;font-size:0;line-height:0;">
              <img src="{src}" width="600" height="250" alt="" style="display:block;width:100%;height:auto;border:0;outline:none;">
            </td>
          </tr>"""


def photo_pair(a, b, top=36):
    """Two squares side by side."""
    def cell(src, pad):
        return (
            f'<td width="50%" valign="top" style="width:50%;padding:{pad};font-size:0;line-height:0;">'
            f'<img src="{src}&width=660&height=660&crop=center" width="276" height="276" alt="" '
            'style="display:block;width:100%;height:auto;border:0;outline:none;"></td>'
        )
    return f"""
          <tr>
            <td style="padding:{top}px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                <tr>{cell(a, "0 6px 0 0")}{cell(b, "0 0 0 6px")}</tr>
              </table>
            </td>
          </tr>"""


def kicker(text):
    return f"""
          <tr>
            <td style="padding:32px 24px 0;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">{text}</td>
          </tr>"""




def display(text):
    return f"""
          <tr>
            <td style="padding:12px 24px 0;font-family:{SERIF};font-size:44px;line-height:46px;font-weight:400;font-style:italic;letter-spacing:-0.01em;color:{INK};">{text}</td>
          </tr>"""




def paragraph(text, top=16):
    return f"""
          <tr>
            <td style="padding:{top}px 24px 0;font-family:{SANS};font-size:16px;line-height:24px;color:{INK};">{text}</td>
          </tr>"""




def note(text, top=12):
    return f"""
          <tr>
            <td style="padding:{top}px 24px 0;font-family:{SANS};font-size:14px;line-height:20px;color:{INK_500};">{text}</td>
          </tr>"""




def button(label, href, top=28):
    """A table with the fill on the cell, not a styled link: Outlook ignores
    padding and background on an anchor, and would render the words alone."""
    return f"""
          <tr>
            <td style="padding:{top}px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                <tr>
                  <td align="center" bgcolor="{EARTH}" style="background-color:{EARTH};">
                    <a href="{href}" style="display:block;padding:18px 24px;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.12em;text-transform:uppercase;color:#ffffff;text-decoration:none;">{label}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>"""




def rule(top=32):
    return f"""
          <tr><td style="padding:{top}px 24px 0;"><div style="height:1px;line-height:1px;font-size:0;background-color:{LINE};">&nbsp;</div></td></tr>"""




def line_items(source="subtotal_line_items"):
    """One row per item: the photograph, then the name, the options and any
    line item properties, then the price. The custom run sends its artwork,
    its print sides and its design notes as properties, so an order for one
    carries the brief on the receipt and the proof can be checked against it.

    Shopify prefixes a property it does not want shown with an underscore,
    and an empty one is dropped rather than printed as a blank line."""
    return f"""
          {{% for line in {source} %}}
          <tr>
            <td style="padding:24px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                <tr>
                  <td width="72" valign="top" style="width:72px;padding-right:16px;">
                    {{% if line.image %}}
                      <img src="{{{{ line | img_url: '144x144', crop: 'center' }}}}" width="72" height="72" alt="{{{{ line.title | escape }}}}" style="display:block;width:72px;height:72px;border:0;outline:none;">
                    {{% else %}}
                      <div style="width:72px;height:72px;background-color:{SURFACE_100};">&nbsp;</div>
                    {{% endif %}}
                  </td>
                  <td valign="top" style="font-family:{SANS};font-size:15px;line-height:22px;color:{INK};">
                    {{{{ line.title }}}}
                    {{% if line.variant.title != 'Default Title' %}}<br><span style="font-family:{MONO};font-size:12px;line-height:18px;color:{INK_500};">{{{{ line.variant.title }}}}</span>{{% endif %}}
                    <br><span style="font-family:{MONO};font-size:12px;line-height:18px;color:{INK_500};">Qty {{{{ line.quantity }}}}</span>
                    {{% for p in line.properties %}}
                      {{% unless p.last == blank or p.first contains '_' %}}
                        <br><span style="font-family:{SANS};font-size:13px;line-height:19px;color:{INK_500};">{{{{ p.first }}}}: {{% if p.last contains '/uploads/' %}}<a href="{{{{ p.last }}}}" style="color:{INK_500};">{{{{ p.last | split: '/' | last }}}}</a>{{% else %}}{{{{ p.last }}}}{{% endif %}}</span>
                      {{% endunless %}}
                    {{% endfor %}}
                  </td>
                  <td width="80" valign="top" align="right" style="width:80px;font-family:{MONO};font-size:14px;line-height:22px;color:{INK};">{{{{ line.line_price | money }}}}</td>
                </tr>
              </table>
            </td>
          </tr>
          {{% endfor %}}"""




def fulfilled_items():
    """The shipping and delivered notifications list what is in that parcel,
    which Shopify hands over as fulfillment line items wrapping the order's
    own line items."""
    return f"""
          {{% for f in fulfillment.fulfillment_line_items %}}
          <tr>
            <td style="padding:24px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                <tr>
                  <td width="72" valign="top" style="width:72px;padding-right:16px;">
                    {{% if f.line_item.image %}}
                      <img src="{{{{ f.line_item | img_url: '144x144', crop: 'center' }}}}" width="72" height="72" alt="{{{{ f.line_item.title | escape }}}}" style="display:block;width:72px;height:72px;border:0;outline:none;">
                    {{% endif %}}
                  </td>
                  <td valign="top" style="font-family:{SANS};font-size:15px;line-height:22px;color:{INK};">
                    {{{{ f.line_item.title }}}}
                    <br><span style="font-family:{MONO};font-size:12px;line-height:18px;color:{INK_500};">Qty {{{{ f.quantity }}}}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          {{% endfor %}}"""


def totals():
    """Subtotal, discount, shipping, tax and total, right aligned the way a
    receipt is read: the eye goes down the right edge to the last figure."""
    def row(label, value, strong=False, cond=None):
        weight = "font-weight:700;" if strong else ""
        size = "16px" if strong else "14px"
        r = f"""
                <tr>
                  <td style="padding:6px 0;font-family:{SANS};font-size:{size};line-height:20px;color:{INK if strong else INK_500};{weight}">{label}</td>
                  <td align="right" style="padding:6px 0;font-family:{SANS};font-size:{size};line-height:20px;color:{INK};{weight}">{value}</td>
                </tr>"""
        return f"{{% if {cond} %}}{r}{{% endif %}}" if cond else r
    return f"""
          <tr>
            <td style="padding:24px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
{row("Subtotal", "{{ subtotal_price | money }}")}
{row("Discount", "-{{ discounts_amount | money }}", cond="discounts_amount > 0")}
{row("Shipping", "{% if shipping_price > 0 %}{{ shipping_price | money }}{% else %}Free{% endif %}")}
{row("Tax", "{{ tax_price | money }}", cond="tax_price > 0")}
              </table>
            </td>
          </tr>""" + rule(16) + f"""
          <tr>
            <td style="padding:16px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
{row("Total", "{{ total_price | money_with_currency }}", strong=True)}
              </table>
            </td>
          </tr>"""


def address_block():
    return f"""
          {{% if shipping_address %}}
          <tr>
            <td style="padding:32px 24px 0;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">Shipping to</td>
          </tr>
          <tr>
            <td style="padding:8px 24px 0;font-family:{SANS};font-size:14px;line-height:21px;color:{INK};">
              {{{{ shipping_address.name }}}}<br>{{{{ shipping_address.address1 }}}}{{% if shipping_address.address2 != blank %}}, {{{{ shipping_address.address2 }}}}{{% endif %}}<br>{{{{ shipping_address.city }}}}{{% if shipping_address.province_code != blank %}}, {{{{ shipping_address.province_code }}}}{{% endif %}} {{{{ shipping_address.zip }}}}<br>{{{{ shipping_address.country }}}}
            </td>
          </tr>
          {{% endif %}}"""


def footer(marketing=False):
    """A receipt is transactional and carries no unsubscribe. Anything sent
    because we want the sale, rather than because they bought, is marketing
    and must carry one: Shopify Email appends its own, and the placeholder is
    here so the line is in the design rather than arriving as a surprise at
    the bottom of someone else's."""
    optout = f"""
          <tr>
            <td style="padding:28px 24px 0;font-family:{SANS};font-size:12px;line-height:18px;color:{INK_300};">
              You are getting this because you ordered from us.
              <a href="{{{{ unsubscribe_link }}}}" style="color:{INK_300};text-decoration:underline;">Unsubscribe</a>.
            </td>
          </tr>""" if marketing else ""
    return optout + f"""
          <tr><td style="padding:40px 24px 0;"><div style="height:1px;line-height:1px;font-size:0;background-color:{LINE};">&nbsp;</div></td></tr>
          <tr>
            <td style="padding:24px 24px 0;font-family:{SANS};font-size:14px;line-height:20px;color:{INK};">{BRAND_LINE}</td>
          </tr>
          <tr>
            <td style="padding:12px 24px 0;font-family:{MONO};font-size:11px;line-height:18px;letter-spacing:0.085em;text-transform:uppercase;">
              <a href="{SHOP}/collections/all" style="color:{INK_500};text-decoration:none;">Shop</a>
              <span style="color:{INK_300};">&nbsp;&middot;&nbsp;</span>
              <a href="{SHOP}/blogs/editorial" style="color:{INK_500};text-decoration:none;">Editorial</a>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px 40px;font-family:{SANS};font-size:12px;line-height:18px;color:{INK_300};">
              {{{{ shop.address.summary }}}}
            </td>
          </tr>"""




def page(title, preheader, body):
    """Everything an email client needs before it will behave.

    The colour-scheme metas stop Apple Mail and Outlook re-inverting the
    dark design into a muddy one of their own. The preheader is the line a client shows beside the subject, hidden
    in the body and padded so the quoted text after it is not pulled in."""
    return f"""<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{title}</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<![endif]-->
<style>
  :root {{ color-scheme: light; supported-color-schemes: light; }}
  body {{ margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }}
  table {{ border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }}
  img {{ -ms-interpolation-mode:bicubic; }}
  a {{ text-decoration:none; }}
  /* The Journal cells cannot stack without this, and a media query is the
     one thing that cannot be written inline. */
  @media only screen and (max-width:600px) {{
    .ar-wrap {{ width:100% !important; }}
    .ar-stack {{ display:block !important; width:100% !important; padding:0 0 24px 0 !important; }}
    .ar-stack img {{ width:100% !important; height:auto !important; }}
  }}
</style>
</head>
<body style="margin:0;padding:0;background-color:{SURFACE_100};">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:{SURFACE_100};">{preheader}</div>
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:{SURFACE_100};">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" class="ar-wrap" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:{PAPER};">
{body}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""




def review_item():
    stars = "".join(
        f"""
                        <td align="center" width="56" style="width:56px;padding:0 4px;">
                          <a href="{{{{ link_{n} }}}}" title="{n} of 5" style="display:block;font-family:Arial, sans-serif;font-size:36px;line-height:44px;color:{SAND};text-decoration:none;">&#9733;</a>
                        </td>"""
        for n in range(1, STAR_ROW_CELLS + 1)
    )
    return f"""
          <!--ITEM-->
          <tr>
            <td style="padding:28px 24px 0;" align="center">
              <img src="{{{{ image }}}}" width="280" alt="{{{{ title }}}}" style="display:block;width:280px;height:auto;border:0;outline:none;">
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 24px 0;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK};">{{{{ title }}}}</td>
          </tr>
          <tr>
            <td align="center" style="padding:16px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>{stars}
                </tr>
              </table>
            </td>
          </tr>
          <!--/ITEM-->"""




def review_request():
    """Sent up to four times, two days after delivery and then two, two and
    five days apart, and each time only for the products in the order that
    have not been reviewed yet. The service fills the headline, the
    paragraph and the preheader for the step it is sending, so the three
    asks share one layout and read as three different emails.

    One row of five stars per product, every star its own link. Tapping one
    lands on /pages/review with that rating already set, so the email is
    where the stars are given and the page only has to take the words and
    the photograph. No email client can take a file upload, so that is as
    close to answering in the email as an inbox allows.

    The promise at the foot is the policy: every genuine review is
    published, whatever it scores. Holding back the low ones is both
    dishonest and, since the FTC's 2024 rule on reviews, unlawful."""
    body = (
        wordmark(service=True)
        + kicker("Order {{ order_name }}")
        + display("{{ headline }}")
        + review_item()
        + note(
            "Tap a star. The next page takes a line or two and, if you have one, a "
            "photo of it on a long run.",
            top=16,
        ).replace('<td style="', '<td align="center" style="', 1)
        + rule(top=32)
        + paragraph("{{ intro }}", top=28)
        + button("Write a review", "{{ review_link }}")
        + note(
            "Every genuine review goes on the product page as written, whatever it "
            "scores.",
            top=20,
        )
        + photo_wide("{{ photo }}", top=40, crop=False)
        + footer(marketing=True)
    )
    return page("{{ subject }}", "{{ preheader }}", body)


# Where the brand posts. The social email is the only place these appear, so
# they live here rather than in the theme settings, which are empty.


def social():
    """Two days after the order. Nothing is for sale in it and nothing is
    asked of the order: the wait between paying and the parcel arriving is
    the one stretch where a customer is thinking about us with nothing to
    look at, so this gives them something to look at. The copy says nothing
    about where the parcel is, because a past order catching up gets this
    one too, and by then it has arrived."""
    body = (
        wordmark(service=True)
        + kicker("Order {{ order_name }}")
        + display("Come and run with us.")
        + paragraph(
            "Thank you again for your order. This is where we post the long runs, "
            "the race-day routines and what we are working on next."
        )
        + "".join(button(label, href, top=28 if i == 0 else 12) for i, (label, href) in enumerate(SOCIAL.items()))
        + photo_pair(IMG["stride_close"], IMG["stride_blur"])
        + note(
            "Running in it? Tag us. We share the ones we love.",
            top=20,
        )
        + footer(marketing=True)
    )
    return page(
        "Come and run with us",
        "The long runs, the routines and what we are working on next.",
        body,
    )




def order_confirmation():
    """Settings > Notifications > Order confirmation. The first email, and
    the only one that has to be a receipt: everything bought, what it cost,
    where it is going. It also sets out what comes next, so the social email
    two days later and the shipping email read as promised rather than as
    surprises."""
    body = (
        wordmark(hero=IMG["desert_runner"])
        + kicker("Order {{ name }}")
        + display("{% if customer.first_name != blank %}Thank you, {{ customer.first_name }}.{% else %}Thank you.{% endif %}")
        + paragraph(
            "Your order is in and we are packing it now. You will get the tracking "
            "number the moment it ships."
        )
        + steps()
        + button("View your order", "{{ order_status_url }}")
        + rule()
        + line_items()
        + totals()
        + address_block()
        + footer()
    )
    return page(
        "Order {{ name }} confirmed",
        "Your order is in. Tracking follows the moment it ships.",
        body,
    )


def shipping_confirmation():
    """Settings > Notifications > Shipping confirmation. The tracking number
    is the whole point of the email, so it sits in a box under the headline
    as large as the discount code in the thank-you, with the carrier's link
    as the button."""
    tracking = f"""
          {{% if fulfillment.tracking_numbers.size > 0 %}}
          <tr>
            <td style="padding:28px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;border:1px solid {LINE};">
                <tr>
                  <td align="center" style="padding:20px 24px 6px;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">{{% if fulfillment.tracking_company != blank %}}{{{{ fulfillment.tracking_company }}}} tracking number{{% else %}}Tracking number{{% endif %}}</td>
                </tr>
                {{% for number in fulfillment.tracking_numbers %}}
                <tr>
                  <td align="center" style="padding:0 24px 20px;font-family:{MONO};font-size:22px;line-height:30px;letter-spacing:0.04em;color:{INK};word-break:break-all;">{{{{ number }}}}</td>
                </tr>
                {{% endfor %}}
              </table>
            </td>
          </tr>
          {{% endif %}}"""
    body = (
        wordmark()
        + kicker("Order {{ name }}")
        + display("It is on its way.")
        + paragraph(
            "Your order has left us. Follow it below. When it lands we will send "
            "a short note on getting the most out of it."
        )
        + tracking
        + "{% if fulfillment.tracking_urls.size > 0 %}"
        + button("Track your parcel", "{{ fulfillment.tracking_urls.first }}")
        + "{% else %}"
        + button("View your order", "{{ order_status_url }}")
        + "{% endif %}"
        + rule()
        + fulfilled_items()
        + address_block()
        + photo_wide(IMG["open_road"], top=40)
        + footer()
    )
    return page(
        "Order {{ name }} has shipped",
        "Your tracking number is inside.",
        body,
    )


def delivered():
    """Shopify's own Delivered notification, sent when the carrier's tracking
    says the parcel arrived. It has to be switched on under Shipping updates
    before it sends at all. It sets up the review ask a day later rather
    than making it, because nobody can say how it held up before it has
    played anything."""
    body = (
        wordmark(hero=IMG["balm_in_hand"])
        + kicker("Order {{ name }}")
        + display("It has arrived.")
        + paragraph(
            "Take it out of the box and put it in your running bag. Apply it before "
            "your next long run."
        )
        + note(
            "In a couple of days we will ask how it held up. A line and a photo "
            "is all it takes.",
            top=20,
        )
        + button("View your order", "{{ order_status_url }}")
        + steps()
        + rule()
        + fulfilled_items()
        + footer()
    )
    return page(
        "Your order has arrived",
        "Put it in your running bag. Apply it before your next long run.",
        body,
    )




def review_thanks():
    """Sent once per order, the moment a review is saved, whatever it scores.
    The code is not conditional on the stars: a reward that only follows a
    good review is what the FTC's 2024 rule forbids, and the email says
    nothing about the score for the same reason."""
    code_box = f"""
          <tr>
            <td style="padding:28px 24px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;border:1px solid {LINE};">
                <tr>
                  <td align="center" style="padding:20px 24px 6px;font-family:{MONO};font-size:11px;line-height:14px;letter-spacing:0.085em;text-transform:uppercase;color:{INK_500};">15% off your next order</td>
                </tr>
                <tr>
                  <td align="center" style="padding:0 24px 20px;font-family:{MONO};font-size:28px;line-height:36px;letter-spacing:0.06em;color:{SAND};">{{{{ code }}}}</td>
                </tr>
              </table>
            </td>
          </tr>"""
    body = (
        wordmark(service=True, hero=IMG["balm_on_skin"])
        + kicker("Order {{ order_name }}")
        + display("{{ headline }}")
        + paragraph(
            "Your review is in. It goes on the product page as written, so the next "
            "person deciding hears it from someone who owns one."
        )
        + code_box
        + note("Enter it at checkout. One use per customer, on anything in the shop.", top=12)
        + button("Use my 15% off", f"{SHOP}/discount/{{{{ code }}}}?redirect=/collections/all")
        + product_trio()
        + photo_pair(IMG["desert_sock"], IMG["stride_blur"], top=40)
        + footer(marketing=True)
    )
    return page(
        "Thank you for your review",
        "Your review is in, and here is 15% off your next order.",
        body,
    )




SERVICE_EMAILS = {
    "review-request.html": review_request,
    "social.html": social,
    "review-thanks.html": review_thanks,
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, build in (("order-confirmation", order_confirmation), ("shipping-confirmation", shipping_confirmation), ("delivered", delivered)):
        html = build()
        (OUT / f"{name}.liquid").write_text(html, encoding="utf-8")
        print(f"{name}.liquid {len(html)} bytes")
    SERVICE_OUT.mkdir(parents=True, exist_ok=True)
    for filename, build in SERVICE_EMAILS.items():
        html = build()
        (SERVICE_OUT / filename).write_text(html, encoding="utf-8")
        print(f"review-service/templates/{filename} {len(html)} bytes")


if __name__ == "__main__":
    main()
