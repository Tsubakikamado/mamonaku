# Mamonaku

Your day on a Japanese station departure board. Classes, meetings and deadlines leave like trains, with their time, their track and their delays.

![The board](docs/board.gif)

*Mamonaku* (まもなく) means “soon”. It is the first word of the announcement before a train comes in.

**[Open it in your browser](https://tsubakikamado.github.io/mamonaku/)**

## Use it

Use it [online](https://tsubakikamado.github.io/mamonaku/), or download [`index.html`](index.html) and open it. That one file is the whole program: there is nothing to install, and your timetable never leaves your browser.

- **Write your timetable**, for every week or for a single day, or **open an `.ics` file** from Google Calendar, Outlook or Apple Calendar.
- **Five kinds of train.** Exams and deadlines run as 特急.
- **Running late?** Click a departure to delay or cancel it, for that day only.
- **Melody and announcement** when it is time to leave, if you turn them on.
- **Japanese in turns with English or Spanish**, or just one of them.
- **Your station**: its name, line colour, and a message along the bottom.

## On a spare screen or as a wallpaper

Press *Full screen*, or choose *Download my board*. That gives you a single file with your timetable inside, which you can open on another computer or load in a program that uses web pages as wallpaper, such as [Lively Wallpaper](https://github.com/rocksdanister/lively).

## Good to know

- Calendars are read once. When yours changes, open the file again and it takes the place of the old one.
- Events that last all day have no departure time, so they go to the running text.
- Browsers stay silent until you click on the page, so click once after opening it if you want sound.
- The spoken announcement uses the voices of your system. Some have no Japanese one.
- It needs a browser from 2023 or later.

## Change it

The source is in `src/`. After editing, run `node scripts/build.mjs` to put `index.html` together and `node --test` to run the tests. There are no dependencies.

`src/core.js` works out when things happen, calendar rules and time zones included. `src/board.js` draws the lights.

## Licence

MIT. The letters are [DotGothic16](https://github.com/fontworks-fonts/DotGothic16) turned into dots by `scripts/dots.py`, under the [SIL Open Font License](font/OFL.txt). The tunes were written for this project. It is not connected with any railway company.
