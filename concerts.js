"use strict";

// Each row has a YouTube ID, credit, camera label, start offset in seconds,
// source duration, extra microphone correction in ms and optional poster size.
// Phones load only the five cameras in "phone", in the order they orbit.
// Camera 01 stays first because every other camera follows its clock.
const concerts = {
  "my-hero": {
    artist: "Foo Fighters", title: "My Hero", venue: "Wembley Stadium", city: "London",
    date: "Sep 3, 2022", duration: 282, first: 0, storage: "parallel-wembley-2022-v1",
    // The original upload is a landscape shot encoded on its side.
    sideways: "ZYHO6F3acVA",
    portrait: "6_unAg-ZsCY",
    // None of these has a cut, so a phone runs exactly five players.
    phone: ["P2KnD7sfpoA", "f0lLel8Kh9o", "UgDrDTSkJEo", "wsBsGL0HurI", "ZYHO6F3acVA"],
    recordings: [
      // The audio alignment is already included in each starting time.
      ["P2KnD7sfpoA", "MTV", "Shane Hawkins · 2022", 67.85, 377.381, 0],
      ["UgDrDTSkJEo", "DORDANZOLA", "Stadium wide", 50.185, 333.661, 0],
      ["s18tiDwXuMk", "Abhishek Dobhal", "Stage right", 23.875, 299.741, 0],
      ["rm_WJNlLCqg", "Cherie’s Music Corner", "Side screens", 7.64, 286.241, 0],
      ["wsBsGL0HurI", "Bobfro Drums", "Upper stands", 2.516, 290.781, 0],
      ["ZYHO6F3acVA", "Will Dawson", "From the pitch", 13.985, 304.121, 0, "hqdefault"],
      ["d6pPRJfi5fI", "RockDuck313", "In the crowd", 2.89, 283.221, 0],
      ["f0lLel8Kh9o", "Joonas Turunen", "Floor view", 18.865, 306.041, 0, "hqdefault"],
      ["E0E3wEj29uE", "Andrew Tickner", "Crowd lights · 360°", -22.417, 265.221, 0, "hqdefault"],
      ["qBfXN_3eUjU", "Laura Hadley", "Stadium panorama", -26.213, 264.261, 0, "hqdefault"],
      ["yVuKxaavDRA", "Slayer (•̀ᴗ•́)", "Far stands", -15.6, 266.801, 0, "hqdefault"],
    ],
    // Each edit uses a different Wembley audience recording, with a
    // few seconds of overlap to synchronize the incoming microphone.
    cuts: {
      s18tiDwXuMk: { at: 272, after: ["qXTpvJ2Adr4", "KAT P", "Stadium lights", -103.568, 181.266] },
      rm_WJNlLCqg: { at: 275, after: ["piyFfx6pSIk", "Very Random Channel", "Side balcony", -61.645, 244.181] },
      d6pPRJfi5fI: { at: 278, after: ["6jenk1JnHVc", "Riccardo Scuotto", "Wembley crowd", -163.055, 142.781] },
      E0E3wEj29uE: { at: 29, before: ["Z5MJNjRtN6A", "Michael J. Keplinger", "Front row", 25.795, 122.661] },
      qBfXN_3eUjU: { at: 33, before: ["OGT9DnzxEyw", "Lauren Wallace", "Right balcony", 5.925, 239.481] },
      yVuKxaavDRA: { at: 22, before: ["6_unAg-ZsCY", "KieranXLeigh", "Stage screen", 0.055, 44.021] }
    }
  },
  creep: {
    artist: "Radiohead", title: "Creep", venue: "Parque Simón Bolívar", city: "Bogotá",
    date: "Apr 25, 2018", duration: 264, first: 1, storage: "paralelo-bogota-2018-v1",
    phone: ["6APGEcz7ixA", "PKwDbUYuA8c", "lK3vQPDmFA8", "SvMahoC2DwU", "-4mBFDvRacw"],
    recordings: [
      ["6APGEcz7ixA", "Erika Zúñiga", "Thom close-up", 29.53, 308.8, 0],
      ["-4mBFDvRacw", "Luis Eduardo Manrique Rivas", "Thom and Jonny", 4.27, 282.16, 30],
      ["PKwDbUYuA8c", "DaVindie", "In the crowd", 1.72, 293.8, 113],
      ["lK3vQPDmFA8", "Eduardo Muñoz Bernales", "Wide shot", 0.16, 289.68, 225],
      ["SvMahoC2DwU", "Alejandro Balcazár", "From the back", 2.02, 258.6, 270],
      ["ouADFxXvcxA", "Angélica H", "Front view", -6.72, 240.16, 40],
      ["nelEkGcadTA", "Music tree channel", "Right side", -7.75, 246.24, 71],
      ["XZmS3c9wusI", "Creaplast Gerencia Camilo Arroyave", "Through the phones", -9.94, 241.82, 64],
      ["zMld56AaOeM", "Felipe Colonia", "Side screens", -14.50, 269.74, 159],
    ]
  },
  "dont-look-back-in-anger": {
    artist: "Oasis", title: "Don’t Look Back in Anger", venue: "Principality Stadium", city: "Cardiff",
    date: "Jul 4, 2025", duration: 280, first: 3, storage: "parallel-cardiff-2025-v1",
    phone: ["MEVq0XXEwQI", "B8_2IW6ZZH4", "J2To_X_eDkQ", "m4r8gc0FqUo", "sC28vSdyfH0"],
    // Keep the first piano notes. Channel 08 begins partway into the intro.
    recordings: [
      ["MEVq0XXEwQI", "rocknpics", "Stadium wide", 25, 309.441, 0],
      ["J2To_X_eDkQ", "Denmark Street Pedal", "Stage left", 19.508, 307.181, 0],
      ["m4r8gc0FqUo", "Sergi M. L.", "Down front", 11.246, 298.701, 0],
      ["B8_2IW6ZZH4", "MASA’s From The Venue", "Noel close-up", 4.864, 290.8, 0],
      ["Kqj6pn1VUPg", "よん", "Side screens", 1.987, 290.661, 0],
      ["sC28vSdyfH0", "Tim Westaway", "In the crowd", 0.296, 292.321, 0],
      ["2DqaEb09FBA", "11iamrosskenny", "Upper tier", 1.959, 286.8, 0],
      ["Fz8sr9ipBZA", "John Wick", "From the rafters", -4.253, 277.421, 0],
      ["49qlKpoHIMA", "Richard Ellis", "Stage right", -6.975, 276.601, 0]
    ],
    cuts: {
      // Use only the opening of the full show. Its timing drifts later.
      "49qlKpoHIMA": { at: 21, before: ["V7FJ4UuSLa4", "Mike Drum Covers", "Lower stands", 6122.469, 7101.181] }
    }
  }
};
