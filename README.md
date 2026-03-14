# YesPunks Drips

**Built from the starter. Adapted into its own project.**

This project began with the **YesPunks starter**, but it has been adapted into a custom creative tool.

This version turns the public API into an interactive **drip-based editor**. Users can generate a Punk, paint custom drips onto it, move it around the stage, switch backgrounds, and export the final composition as a PNG.

It is built on top of:

- the original CryptoPunks dataset
- the YesPunks transformation layer
- the public YesPunks API
- the original YesPunks starter structure, adapted into a custom experience

---

# What This Project Does

This project includes:

- shared YesPunks visual language
- custom stage-based editor
- random YesPunk loading
- optional original punk pixel loading
- local SVG rendering from API pixel data
- paint mode for lane-based drips
- drag mode for free placement on the stage
- background color switching
- adjustable punk size
- adjustable drip lane count
- client-side PNG export
- mobile-friendly layout improvements

The result is a **custom YesPunks creative tool**, not just the base starter.

---

# How It Works

The app loads:

- pixel data from the YesPunks API
- a random YesPunk from the public supply

That pixel data is rendered locally as SVG and placed on a composition stage.

Users can then:

- generate a new punk
- switch between **paint** and **drag** mode
- choose a background color
- resize the punk
- divide each source pixel into multiple drip lanes
- paint drips directly onto the punk
- move the punk around the stage
- export the final composition as a PNG

Drips are generated client-side and grow while the pointer is held down.

---

# Links

Website  
https://yespunks.xyz

API  
https://api.yespunks.xyz

GitHub  
https://github.com/yespunks

Filter8 X-
https://x.com/0xfilter8

