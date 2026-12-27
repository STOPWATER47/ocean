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
      depot: { name: "Collection depot", lat: 33.499, lng: 126.531 },
      segments: [
        R("JJ-01", "Hyeopjae Beach", 33.394, 126.239, "shore", "verified", 9, [132, 92, 27, 52, 27]),
        R("JJ-02", "Gwakji Beach", 33.451, 126.305, "shore", "candidate", 6, [56, 35, 0, 23, 35]),
        R("JJ-03", "Iho Taewoo Beach", 33.498, 126.452, "shore", "collected", 1, [20, 12, 0, 0, 12]),
        R("JJ-04", "Samyang Beach", 33.525, 126.586, "shore", "unobserved", 14),
        R("JJ-05", "Hamdeok Beach", 33.543, 126.669, "shore", "verified", 11, [209, 136, 50, 79, 50]),
        R("JJ-06", "Woljeong-ri coast", 33.556, 126.796, "shore", "candidate", 7, [130, 95, 0, 42, 42]),
        R("JJ-07", "Gwangchigi coast", 33.452, 126.928, "shore", "verified", 13, [102, 173, 57, 80, 44], "foot"),
        R("JJ-08", "Pyoseon Beach", 33.326, 126.836, "shore", "planned", 10, [59, 87, 14, 31, 14]),
        R("JJ-09", "Jungmun Saekdal", 33.245, 126.412, "shore", "unobserved", 18),
        R("JJ-10", "Hwangwuchi coast", 33.237, 126.327, "shore", "verified", 16, [40, 84, 50, 65, 40], "foot"),
        R("JJ-11", "Chagwido / Gosan waters", 33.302, 126.163, "water", "candidate", 12, [59, 135, 59, 89, 30], "boat"),
        R("JJ-12", "Udo Hagosudong", 33.509, 126.953, "shore", "unobserved", 21)
      ]
    },
    danang: {
      id: "danang", name: "Da Nang", center: [16.07, 108.215], zoom: 12,
      depot: { name: "Collection depot", lat: 16.060, lng: 108.205 },
      segments: [
        R("DN-01", "Nam O Beach", 16.118, 108.128, "shore", "verified", 12, [193, 92, 29, 29, 92]),
        R("DN-02", "Xuan Thieu Beach", 16.095, 108.145, "shore", "candidate", 8, [82, 39, 0, 20, 51]),
        R("DN-03", "Thanh Binh Beach", 16.077, 108.207, "shore", "verified", 10, [308, 84, 35, 0, 147]),
        R("DN-04", "Tho Quang fishing port", 16.090, 108.245, "water", "verified", 15, [79, 106, 53, 69, 43], "boat"),
        R("DN-05", "Man Thai Beach", 16.083, 108.249, "shore", "planned", 9, [107, 122, 52, 79, 52]),
        R("DN-06", "Bai But, Son Tra", 16.104, 108.287, "shore", "unobserved", 20, null, "foot"),
        R("DN-07", "My Khe Beach", 16.061, 108.247, "shore", "collected", 1, [38, 26, 0, 0, 26]),
        R("DN-08", "Bac My An Beach", 16.045, 108.251, "shore", "candidate", 6, [92, 60, 0, 0, 60]),
        R("DN-09", "Non Nuoc Beach", 16.000, 108.267, "shore", "unobserved", 17),
        R("DN-10", "Han River mouth", 16.087, 108.225, "water", "candidate", 11, [77, 45, 12, 27, 36], "boat")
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
  // Citizen clean-ups (sample). start/end are hours of the day; people are made-up initials.
  const events = {
    jeju: [
      { id: "EV-J1", seg: "JJ-03", date: "2026-12-26", start: 9, end: 11, kind: "beach", spots: 20, joined: 12, host: "Iho neighbours", people: ["SY", "MK", "JH", "DH", "YJ"] },
      { id: "EV-J2", seg: "JJ-01", date: "2026-12-26", start: 14, end: 17, kind: "beach", spots: 15, joined: 6, host: "Hallim youth club", people: ["HR", "SJ", "MJ"] },
      { id: "EV-J3", seg: "JJ-05", date: "2026-12-27", start: 7, end: 10, kind: "beach", spots: 25, joined: 18, host: "Hamdeok runners", people: ["KB", "EJ", "SH", "NY", "TW", "JS"] },
      { id: "EV-J4", seg: "JJ-11", date: "2026-12-27", start: 13, end: 15, kind: "boat", spots: 8, joined: 5, host: "Gosan fishing village", people: ["GS", "YH"] },
      { id: "EV-J5", seg: "JJ-08", date: "2026-12-28", start: 10, end: 13, kind: "beach", spots: 30, joined: 9, host: "Pyoseon school club", people: ["DY", "AR", "IS"] },
      { id: "EV-J6", seg: "JJ-07", date: "2026-12-29", start: 8, end: 11, kind: "rocky", spots: 12, joined: 7, host: "Seongsan divers", people: ["HN", "BK", "OJ", "CW"] }
    ],
    danang: [
      { id: "EV-D1", seg: "DN-07", date: "2026-12-26", start: 6, end: 8, kind: "beach", spots: 30, joined: 21, host: "My Khe morning runners", people: ["TL", "MH", "AN", "QV", "PT", "HD"] },
      { id: "EV-D2", seg: "DN-03", date: "2026-12-26", start: 15, end: 18, kind: "beach", spots: 25, joined: 9, host: "Student volunteers", people: ["KH", "DT", "LN"] },
      { id: "EV-D3", seg: "DN-04", date: "2026-12-27", start: 7, end: 10, kind: "boat", spots: 10, joined: 6, host: "Tho Quang fishers", people: ["VH", "NB"] },
      { id: "EV-D4", seg: "DN-01", date: "2026-12-27", start: 14, end: 17, kind: "beach", spots: 20, joined: 14, host: "Lien Chieu youth", people: ["TP", "GA", "HN", "MK", "BT"] },
      { id: "EV-D5", seg: "DN-10", date: "2026-12-28", start: 8, end: 11, kind: "river", spots: 15, joined: 4, host: "Han River friends", people: ["QA", "LT"] },
      { id: "EV-D6", seg: "DN-05", date: "2026-12-29", start: 6, end: 9, kind: "beach", spots: 25, joined: 11, host: "Son Tra students", people: ["DV", "PH", "TN", "AK"] }
    ]
  };
  const leaders = {
    jeju: [["Hamdeok runners", "KB", 360], ["Hallim youth club", "HR", 340], ["Ocean Bridge team", "OB", 210], ["Iho neighbours", "SY", 160]],
    danang: [["My Khe morning runners", "TL", 420], ["Lien Chieu youth", "TP", 250], ["Ocean Bridge team", "OB", 210], ["Son Tra students", "DV", 180]]
  };
  return { CLASSES, regions, samples, events, leaders };
})();
