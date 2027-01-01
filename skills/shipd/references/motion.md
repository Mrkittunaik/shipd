# Motion

Decide what moves and why. Movement should answer the visitor or explain something. One signature movement per site.

- State changes: 100 to 200 ms. Things entering: 200 to 400 ms. Slow fades on big photos: up to 700 ms.
- Animate `transform` and `opacity`. Name the properties in `transition`.
- Content is visible without JavaScript. Never hide text and wait for a script.
- CSS first. View timelines cover most scroll effects. Use Motion for React interfaces, GSAP for long scenes, a shader for one live surface.
- Gradients: use the brand colours, add grain so they do not band, and use them on one surface.
- Always handle `prefers-reduced-motion`. Keep the meaning, drop the movement.
- Anything that moves by itself for more than five seconds needs a way to pause.
- Stop drawing when the element is off screen or the tab is hidden.

Components: `reveal`, `marquee`, `wipe`, `orb`, `grain-wash`.
