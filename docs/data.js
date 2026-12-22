/* Sample data for the front-end demo. Locations are approximate beach/port points.
   Counts, dates and people are made-up examples, not observations. */
window.OCEAN_DATA = (function () {
  const CLASSES = [
    { id: "PET bottle", short: "PET", color: "#2070FF", hazard: 3 },
    { id: "Polystyrene/Styrofoam", short: "Foam", color: "#FF8A00", hazard: 5 },
    { id: "Net", short: "Net", color: "#D0382C", hazard: 12 },
    { id: "Buoy", short: "Buoy", color: "#009C7A", hazard: 6 },
    { id: "Other", short: "Other", color: "#919894", hazard: 2 }
  ];
  // status: unobserved | candidate | verified | planned | collected
  const R = (code, name, lat, lng, surface, status, days, counts, access) =>
    ({ id: code, name, lat, lng, surface, status, days, counts: counts || null, access: access || "road" });
  const regions = {
    jeju: {
      id: "jeju", name: "Jeju", center: [33.38, 126.55], zoom: 10,
      depot: { name: "Collection depot (sample)", lat: 33.499, lng: 126.531 },
      segments: [
        R("JJ-01", "Hyeopjae Beach", 33.394, 126.239, "shore", "verified", 9, [6, 4, 1, 2, 1]),
        R("JJ-02", "Gwakji Beach", 33.451, 126.305, "shore", "candidate", 6, [3, 2, 0, 1, 2]),
        R("JJ-03", "Iho Taewoo Beach", 33.498, 126.452, "shore", "collected", 1, [2, 1, 0, 0, 1]),
        R("JJ-04", "Samyang Beach", 33.525, 126.586, "shore", "unobserved", 14),
        R("JJ-05", "Hamdeok Beach", 33.543, 126.669, "shore", "verified", 11, [8, 5, 2, 3, 2]),
        R("JJ-06", "Woljeong-ri coast", 33.556, 126.796, "shore", "candidate", 7, [4, 3, 0, 1, 1]),
        R("JJ-07", "Gwangchigi coast", 33.452, 126.928, "shore", "verified", 13, [5, 9, 3, 4, 2], "foot"),
        R("JJ-08", "Pyoseon Beach", 33.326, 126.836, "shore", "planned", 10, [4, 6, 1, 2, 1]),
        R("JJ-09", "Jungmun Saekdal", 33.245, 126.412, "shore", "unobserved", 18),
        R("JJ-10", "Hwangwuchi coast", 33.237, 126.327, "shore", "verified", 16, [3, 7, 4, 5, 3], "foot"),
        R("JJ-11", "Chagwido / Gosan waters", 33.302, 126.163, "water", "candidate", 12, [2, 5, 2, 3, 1], "boat"),
        R("JJ-12", "Udo Hagosudong", 33.509, 126.953, "shore", "unobserved", 21)
      ]
    },
    danang: {
      id: "danang", name: "Da Nang", center: [16.07, 108.215], zoom: 12,
      depot: { name: "Collection depot (sample)", lat: 16.060, lng: 108.205 },
      segments: [
        R("DN-01", "Nam O Beach", 16.118, 108.128, "shore", "verified", 12, [9, 4, 1, 1, 4]),
        R("DN-02", "Xuan Thieu Beach", 16.095, 108.145, "shore", "candidate", 8, [5, 2, 0, 1, 3]),
        R("DN-03", "Thanh Binh Beach", 16.077, 108.207, "shore", "verified", 10, [11, 3, 1, 0, 5]),
        R("DN-04", "Tho Quang fishing port", 16.090, 108.245, "water", "verified", 15, [6, 8, 4, 5, 3], "boat"),
        R("DN-05", "Man Thai Beach", 16.083, 108.249, "shore", "planned", 9, [4, 5, 2, 3, 2]),
        R("DN-06", "Bai But, Son Tra", 16.104, 108.287, "shore", "unobserved", 20, null, "foot"),
        R("DN-07", "My Khe Beach", 16.061, 108.247, "shore", "collected", 1, [2, 1, 0, 0, 1]),
        R("DN-08", "Bac My An Beach", 16.045, 108.251, "shore", "candidate", 6, [3, 2, 0, 0, 2]),
        R("DN-09", "Non Nuoc Beach", 16.000, 108.267, "shore", "unobserved", 17),
        R("DN-10", "Han River mouth", 16.087, 108.225, "water", "candidate", 11, [7, 4, 1, 2, 3], "boat")
      ]
    }
  };
  // Detection review samples: boxes are [x1, y1, x2, y2] on a 1000 x 640 canvas.
  const samples = {
    shore: {
      title: "Shore sample (illustration)", surface: "shore",
      detections: [
        { cls: "Polystyrene/Styrofoam", conf: 0.91, box: [118, 382, 238, 452] },
        { cls: "Polystyrene/Styrofoam", conf: 0.87, box: [262, 418, 352, 478] },
        { cls: "PET bottle", conf: 0.84, box: [430, 440, 488, 470] },
        { cls: "Net", conf: 0.78, box: [560, 360, 760, 470] },
        { cls: "Buoy", conf: 0.82, box: [790, 410, 852, 470] },
        { cls: "Polystyrene/Styrofoam", conf: 0.41, box: [868, 300, 948, 352], fp: "white rock" },
        { cls: "PET bottle", conf: 0.66, box: [330, 520, 384, 548] },
        { cls: "PET bottle", conf: 0.62, box: [338, 524, 390, 552], dup: true },
        { cls: "Other", conf: 0.58, box: [640, 520, 712, 566] }
      ]
    },
    water: {
      title: "Water sample (illustration)", surface: "water",
      detections: [
        { cls: "PET bottle", conf: 0.88, box: [210, 260, 262, 290] },
        { cls: "PET bottle", conf: 0.81, box: [300, 300, 350, 326] },
        { cls: "Polystyrene/Styrofoam", conf: 0.86, box: [420, 220, 520, 280] },
        { cls: "Buoy", conf: 0.9, box: [610, 330, 666, 386] },
        { cls: "Net", conf: 0.72, box: [700, 230, 880, 320] },
        { cls: "PET bottle", conf: 0.39, box: [140, 420, 196, 444], fp: "sun glare" },
        { cls: "Other", conf: 0.6, box: [520, 420, 590, 460] }
      ]
    }
  };
  const events = {
    jeju: [
      { id: "EV-J1", seg: "JJ-03", date: "2026-12-27", time: "09:00", spots: 20, joined: 12, host: "Jeju coastal volunteers (sample)" },
      { id: "EV-J2", seg: "JJ-01", date: "2026-12-28", time: "14:00", spots: 15, joined: 6, host: "Hallim youth club (sample)" }
    ],
    danang: [
      { id: "EV-D1", seg: "DN-07", date: "2026-12-27", time: "06:30", spots: 30, joined: 21, host: "My Khe morning runners (sample)" },
      { id: "EV-D2", seg: "DN-03", date: "2026-12-28", time: "16:00", spots: 25, joined: 9, host: "Student volunteers (sample)" }
    ]
  };
  const leaders = {
    jeju: [["Hallim youth club", 340], ["Ocean Bridge team", 210], ["Iho neighbours", 160]],
    danang: [["My Khe morning runners", 420], ["Ocean Bridge team", 210], ["Son Tra students", 180]]
  };
  return { CLASSES, regions, samples, events, leaders };
})();
