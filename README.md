<img src="docs/cover.jpg" width="100%" alt="Shipd: website, admin panel and backend from one sentence. Shown with a matrimony site with 3D gold rings on desktop and phone, and its admin panel.">


# Shipd

Ask an AI for a website and you often get the same one: purple gradient, centred headline, three equal cards. Shipd plugs into the AI app you already use and gives it a designer's habits. It plans the site, picks a style that fits the business, writes the page in one pass, looks at it on a phone and a desktop, and fixes what it sees. The admin panel and backend come ready, so your plan's limits go to the design.

**[See every component in every style](https://mrkittunaik.github.io/shipd/)**

## Install

You need [Node.js 20](https://nodejs.org) or newer, and Chrome or Edge for the page checks. In your project folder:

```bash
npx -y github:Mrkittunaik/shipd init claude-code
```

Use `claude-desktop`, `cursor` or `vscode` in place of `claude-code` for those apps. Restart the app, then ask in your own words:

> Build a website for my bakery in Warangal with Shipd. We sell milk bread, buns and cakes.

Shipd has no AI of its own and needs no AI key. Your app does the thinking on your existing plan.

## How it works

1. **Plan.** A few short questions, three style options, a section list for this kind of business.
2. **Start.** One step writes the style, a working admin panel and a working backend.
3. **Website.** The whole page in one pass. One check shows it on phone and desktop with a list of faults. One edit fixes them.
4. **Connect.** The site, the admin panel and the backend already speak to each other.

This sample matrimony site uses the premium `aurora` style, the `matrimony` plan, and rings drawn in 3D:

<img src="docs/example.jpg" width="100%" alt="Toranam, a sample matrimony site: huge black type on a moving peach and blue field, two gold rings in 3D, and a search bar">

## The admin panel

<img src="docs/admin.jpg" width="100%" alt="Admin panel with a list of profiles, each with View, Edit and Delete">

- View, edit and delete for everything. Deleted records wait in a bin and can be put back.
- Orders, bookings or enquiries that wait for you, on the first screen.
- Payments received and pending. Each customer's earlier orders.
- Who signed in and when, wrong passwords included. Who changed what.
- Owner and staff logins, photo upload, site text. Works on a phone.

The backend is one Node.js file with SQLite and no packages to install. It needs Node.js 22.13 or newer. Want Python, PHP, Java or Go? Say so, and your AI app builds the backend in that language from the same address list (`API.md`). The admin panel stays as it is.

## What is inside

| | |
|---|---|
| 32 site plans | Shop, restaurant, matrimony, clinic, school, courses, hotel, travel, salon, gym, events, jobs, factory, builder, cars, consultancy, home services, logistics, marketplace, property, interiors, farm, temple, agency, app, software, artist, portfolio, news, information, charity and local service. |
| 23 styles | Three premium ones come first: Aurora, Porcelain and Midnight. Colours, fonts, layout rules and movement. Your brand colour is adjusted until text on it is readable. Corners can be sharp, soft, round or mixed. |
| 114 components | 40 buttons, 10 cards, 21 kinds of movement, 20 sections, and headers, first screens, moving colour fields, admin pieces, a 3D building viewer and 3D gold rings. |
| 24 design skills | By Emil Kowalski, Vercel, Anthropic and Impeccable: type, layout, colour, UX writing, motion, gestures, phones and last checks. |
| 141 UX rules | And 34 landing page patterns, 74 font pairs and 194 palettes from UI UX Pro Max. |
| 268 fonts | With weights and links, 81 of them for Telugu, Hindi, Tamil and other Indian scripts. |
| 111 code libraries | Motion, 3D, charts, forms, admin and backend, with the licence npm lists for each. |
| 34 free sources | Photos, icons, illustrations, 3D and templates, with the licence and credit rule for each. |

## Tools your AI app gets

| Tool | What it does |
|---|---|
| `plan_site` | Turns a brief into questions, styles, sections, admin screens and data models |
| `start_project` | Writes the style, admin panel and backend. Never overwrites a file |
| `get_style` | Gives the CSS variables and rules for a style, in your brand colour |
| `find_components` | Lists components, or returns the code of several at once |
| `find_skills`, `search_design` | Open a design skill, or search UX rules, page patterns, charts, font pairs and palettes |
| `find_fonts`, `find_libraries`, `find_sources` | Search the lists above |
| `find_images`, `save_image` | Search photos that allow commercial use (Wikimedia Commons and Openverse need no key), and save one with its credit |
| `find_icons`, `find_3d` | Search open icon sets, and CC0 models, textures and light maps |
| `check_page` | The whole page in one picture per screen size, with weak contrast, cut-off text, sideways scroll, small buttons and errors listed |
| `audit_design` | Finds signs of generated design, accessibility gaps and missing search tags |
| `read_guide` | Opens a guide: website, admin, backend, premium look, UX, motion, 3D or search |

You can run two of them without an AI app:

```bash
npx -y github:Mrkittunaik/shipd audit ./my-site
npx -y github:Mrkittunaik/shipd check ./my-site/index.html
```

## Better photos

Photo search works without a key through Openverse. For more choice, add a free key from [Pexels](https://www.pexels.com/api/), [Unsplash](https://unsplash.com/developers) or [Pixabay](https://pixabay.com/api/docs/) to the `shipd` entry in your app's config:

```json
"env": { "PEXELS_API_KEY": "your key" }
```

## 3D buildings

The viewer turns, zooms and switches between day and night. It loads a GLB file, such as one exported by the architect. Without a file it draws the sample block in the picture above, which is a clean model and not a realistic one.

## Limits

- This is version 0.3. The result depends on the AI model you use it with.
- The backend has logins for owners and staff. Accounts for visitors, online payment, email and SMS are not built in. The backend guide says how to add them.
- Licences change. Check the source before you launch.
- It learns from well-made sites. It does not copy anyone's brand, pictures or pages.

## Help build it

```bash
git clone https://github.com/Mrkittunaik/shipd.git
cd shipd
npm install
npm test
npm run gallery
```

A component is one block in `components/`. Use the style variables, make it work with a keyboard and at 390px, and add code only if you wrote it or its licence allows it.

## Thanks

The `library` folder holds other people's work, unchanged, with each licence beside it:

| From | Licence |
|---|---|
| [Emil Kowalski's skills](https://github.com/emilkowalski/skill) | MIT |
| [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) | MIT |
| [Anthropic frontend-design](https://github.com/anthropics/skills) | Apache 2.0 |
| [Impeccable](https://github.com/pbakaus/impeccable) by Paul Bakaus | Apache 2.0 |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | MIT. Its tables were turned into JSON, with some index columns left out. |

Everything else is MIT. Made by [Kittu](https://github.com/Mrkittunaik).
