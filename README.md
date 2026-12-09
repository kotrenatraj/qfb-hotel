# QFB Hotel website

Static homepage for QFB Hotel (rooms, gallery, contact), hosted on GitHub Pages at https://qfbhotel.com (domain DNS at Cloudflare).

- `index.html` page content (edit phone, email and address in the Contact section)
- `styles.css` styling
- `script.js` mobile menu, gallery lightbox, enquiry form
- `images/` logo and hotel photos (`images/menu/` holds the restaurant menu pages)
- `menu/QFB-Menu.pdf` restaurant menu PDF. To update the menu, replace this PDF and re-render the page images, e.g. `pdftoppm -jpeg -scale-to-x 1400 -scale-to-y -1 menu/QFB-Menu.pdf images/menu/menu` (full) and `-scale-to-x 560` for the `-thumb` files
