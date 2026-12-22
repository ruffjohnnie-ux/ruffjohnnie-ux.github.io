// Shared project list.
// The home page reads this to build the Projects area.
//
// TO ADD A NEW PROJECT:
// 1. Copy one file in the projects/ folder (for example projects/helper.html).
// 2. In the copy, change the <title>, the heading and the text.
// 3. Add one block to the list below.
//    - "title": the project name.
//    - "line": one short line about the project.
//    - "page": the path to the project page (it must match the new file).
// That is all. The home page updates by itself.

window.PROJECTS = [
  {
    title: "Helper",
    line: "My Jarvis-style AI assistant, built with Freebuff Code.",
    page: "projects/helper.html",
  },
  {
    title: "Revoice",
    line: "My own AI voice app, built with Freebuff Code.",
    page: "projects/revoice.html",
  },
  {
    title: "Video Downloader",
    line: "A Chrome extension that saves videos from web pages at 720p or 1080p.",
    page: "projects/video-downloader.html",
  },
];
