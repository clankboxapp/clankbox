# Your own plugin in five minutes

Make an instrument or an effect for Clankbox and hear it. You need to know a little JavaScript.

## 1. Get ready, once

1. Install **Node 24** from [nodejs.org/en/download](https://nodejs.org/en/download). Choose v24 in the list there. A newer one should work too, but we only tried 24.
2. Download the Clankbox project and unpack it.
3. Open a terminal in its folder, the one with `package.json` in it. **Windows:** open the folder in Explorer, click into the address bar, type `cmd` and press Enter. **Mac:** right-click the folder and choose **New Terminal at Folder**. **Linux:** right-click in the folder and open a terminal.
4. Type this and wait until it is done:

```
npm install
```

It ends with a line like `added 2 packages`. You can ignore a warning about install scripts.

## 2. Make it

```
npm run new
```

It asks for a name, whether you want an instrument or an effect, and what to start from. Or say it all at once, with `synth`, `drum` or `effect`:

```
npm run new -- synth "My Synth"
```

You now have a folder in `src/plugins/` that already works. For My Synth it is `src/plugins/mySynth/`.

## 3. Hear it

```
npm run dev
```

Clankbox opens in your browser. Click the button there, and a small song plays with your plugin in it. Leave the terminal open.

## 4. Change one line

Open the sound of your plugin in any text editor: `engine.js` for an instrument, `audio.worklet.js` for an effect. Lines marked with → are there to be changed. In My Synth, for example, make this

```js
  const filter=voice.filter('lowpass',c.tone,1);
```

into this, and save the file:

```js
  const filter=voice.filter('lowpass',c.tone,12);
```

The page plays the new sound by itself and keeps your song. `plugin.js` holds the name, the knobs and the presets. If something is wrong, the page and the terminal name the file and the line, and the version before goes on playing.

To see the knobs of an instrument, double-click its channel. An effect shows them in the **Mixer**.

## 5. Is it ready?

Open a second terminal in the same folder:

```
npm run check -- my-synth
```

It tells you whether your plugin sounds, goes silent, comes back from a saved song and isn’t far too loud. You don’t need a reference sound or entries in the tables of the manual. The Clankbox team adds these.

## 6. Share it

- **To let somebody play it,** type `npm run build` and send the file `index.html`. It is all of Clankbox with your plugin inside. Songs never carry a plugin, so your songs need this file too.
- **To get it into Clankbox,** zip your folder from `src/plugins/`. On the Clankbox page on GitHub choose **New issue**, then **I made a plugin**, and drop the zip file into the form. If you know pull requests, you can send one instead. It has to be your own work, and you agree that it is published under the MIT licence, like the rest of Clankbox. No samples, and no names of other products or companies.

Stop `npm run dev` with Ctrl+C. Want to know more? [Adding a plugin](ADDING-A-PLUGIN.md) explains everything a plugin can do.
