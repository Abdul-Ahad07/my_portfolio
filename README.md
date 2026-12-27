# The Office — 3D portfolio

Interactive 3D office portfolio of Abdul Ahad (Developer & Designer).

**Live:** https://abdul-ahad07.github.io/my_portfolio/

## What it is

An isometric 3D office built with Three.js. You enter as **YOU**, the receptionist walks you to the **Boss Cabin**, and every room holds a part of the portfolio:

| # | Room | Content |
|---|------|---------|
| 01 | Reception | Welcome / intro |
| 02 | Work Studio | 3 projects (ElectraMan, Mashriq by Ahmad, GenomeLab) |
| 03 | Design Room | Skills & tools |
| 04 | Meeting Room | Book a meeting → contact form |
| 05 | Operations | Journey timeline |
| 06 | The Lounge | About + photo + stats |
| 07 | Boss Cabin | Contact |

## Files

- `index.html` — page + UI overlays (top bar, room menu, toast, panel, contact modal)
- `style.css` — all UI styles (responsive)
- `script.js` — Three.js scene: office, characters, walking, intro, rooms, panels
- `assets/three.module.js` — Three.js r160 (local copy, no CDN needed)
- `assets/photo.webp`, `assets/work-*.jpg` — photo + project screenshots

## Controls

- Click a room in the top bar / left menu → the visitor walks there and the room panel opens
- Click anywhere on the floor → the visitor walks to that spot
- **Quality** button (top-right) → Lightweight / High (shadows + sharper render)
- Contact form → opens WhatsApp with the message filled in
