# Broadsheet

A small desktop-publishing program that runs in your web browser: flyers, brochures,
newsletters, cards. It was written as an open replacement for Microsoft Publisher,
which Microsoft retired in October 2026.

It is plain JavaScript with no dependencies and no build step. There is nothing to
install and nothing compiled. Every line that runs is in this folder and can be read.

## Run it

**Use it now:** <https://mikeybeez.github.io/broadsheet/>. Nothing to install. Your work stays in your own browser.

To run your own copy, note that browsers only load the program's modules from a web address, not by double-clicking
`index.html`. From this folder, start any small web server. Python ships with one:

```
python3 -m http.server 8000
```

Then open <http://localhost:8000> in Chrome, Safari, Firefox or Edge.

## What it does

- **Pages** in Letter, Legal, Tabloid, A4, A5, postcard or business-card size, tall or wide,
  or any custom size. Add, copy, reorder and delete pages.
- **Text frames, rectangles, ellipses, lines and pictures** that you draw, drag, resize
  and stack in front of or behind each other.
- **Text that flows from frame to frame**, the core Publisher feature. Link frames and a
  story runs from one into the next, across columns and across pages. A red **+** marks a
  frame where text is left over.
- **Fonts, sizes, colors, bold, italic, alignment, line spacing and paragraph spacing**,
  plus frame backgrounds and borders.
- **Pictures** from your computer with Picture, or by dragging files onto a page.
  Very large photos are scaled down to 2400 pixels so files stay small.
- **Templates**: flyer, trifold brochure (with fold lines), and a two-page newsletter.
- **Undo and redo** for every change.
- **Print, or make a PDF** with Print / PDF → "Save as PDF". Margin guides, fold lines and
  editing marks never print.
- **Your work is kept** in the browser as you go. **Save** writes a `.broadsheet.json` file
  you can open again anywhere with **Open**.

## Using it

| To | Do this |
|---|---|
| Draw something | Pick Text, Rectangle, Ellipse or Line, then drag on a page. A single click makes a standard size. |
| Change something | Click it, then use the panel on the right. |
| Type text | Double-click a text frame, or select it and type in the box on the right. |
| Flow text onward | Select a frame, press **Link to next frame…**, then click the next frame. |
| Keep a picture's shape while resizing | Hold Shift while dragging a corner. |

Keys: `V` select, `T` text, `R` rectangle, `E` ellipse, `L` line, arrows nudge (Shift for
⅛ inch), `Delete` removes, `Ctrl/⌘` + `Z` undo, `Shift+Z` redo, `C` `X` `V` `D` copy, cut,
paste, duplicate, `S` save, `O` open, `P` print, `Esc` cancels.

## What it does not do (yet)

- It cannot open Microsoft `.pub` files. That format was never published. Save old
  publications as PDF from Publisher, or rebuild them here.
- One style per story: a whole linked story shares one font and size. Use a separate
  frame for a headline.
- No text wrap around pictures, no rotation, no mail merge.

## How it is built

| File | Job |
|---|---|
| `js/model.js` | The document: pages, objects, stories, linking frames, file repair. |
| `js/flow.js` | Text flow. Splits a story into words and finds, by binary search, how many fit in each frame. |
| `js/render.js` | Draws pages and objects as HTML and SVG. |
| `js/app.js` | The editor: mouse, keyboard, tools, pages, undo, pictures. |
| `js/inspector.js` | The settings panel on the right. |
| `js/templates.js` | The starter documents. |
| `js/io.js` | Save, open, autosave and picture import. |

All sizes are stored in points (72 to the inch). A document is plain JSON, so it is easy
to read, compare and generate with other programs.

## Tests

```
node --test
```

These test the text-flow logic. The editor itself was also checked in a real browser:
templates, flowing text, resizing, drawing, linking, undo, save and open, autosave,
pictures, and PDF output.

## License

MIT. See `LICENSE`.
