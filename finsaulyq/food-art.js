"use strict";
/* Себеттердің суреттері: өзіміз салған жалпақ SVG, интернетсіз де көрінеді. viewBox 0 0 64 64.
   Кілті — үлгі себеттің аты (кіші әріппен). Басқа себетке жалпы тәрелке шығады. */
const FOOD_ART = (() => {
  const plate = '<circle cx="32" cy="33" r="27" fill="#fff" stroke="#dfe3ea" stroke-width="2"/><circle cx="32" cy="33" r="20" fill="none" stroke="#eef1f5" stroke-width="2"/>';
  const bowl = (fill) => `<path d="M7 30h50a25 23 0 0 1-50 0z" fill="#f1e2c6"/><ellipse cx="32" cy="30" rx="25" ry="7" fill="${fill}"/><path d="M12 38a22 18 0 0 0 40 0" fill="none" stroke="#e3cfa8" stroke-width="2"/>`;
  const B = (s) => `<g transform="translate(0 5)">${s}</g>`; // тостағанды ортаға түсіреді
  const c = (x, y, r, f, s = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${s ? ` stroke="${s}" stroke-width="1.5"` : ""}/>`;
  const banana = (x, y) => c(x, y, 4, "#f8e37c", "#e6c24a") + c(x, y, 1.2, "#e6c24a");
  const nut = (x, y) => `<path d="M${x - 3} ${y}q3-5 6 0q-3 5-6 0z" fill="#8b5a2b"/>`;
  const egg = (x, y) => `<path d="M${x - 10} ${y}q-2-9 7-9q6-4 11 2q7 3 2 10q-3 6-12 4q-9 2-8-7z" fill="#fffdf7" stroke="#eee6d6"/>` + c(x + 1, y - 1, 4.5, "#f7b733");
  const cuc = (x, y) => c(x, y, 5, "#6fbf5b") + c(x, y, 3.4, "#c9ecb4") + c(x - 1, y, .6, "#6fbf5b") + c(x + 1, y + 1, .6, "#6fbf5b");
  const tom = (x, y) => c(x, y, 5, "#e5484d") + c(x, y, 3, "#f47c7f") + c(x, y, .8, "#fbd1d2");
  const bread = (x, y) => `<rect x="${x}" y="${y}" width="15" height="17" rx="5" fill="#6b4226"/><rect x="${x + 2}" y="${y + 3}" width="11" height="12" rx="3" fill="#8a5a3c"/>`;
  const meat = (x, y, f, g) => `<path d="M${x} ${y}q10-8 22-2q6 6-1 12q-12 5-21-1q-5-4 0-9z" fill="${f}"/>` + (g ? `<path d="M${x + 5} ${y - 2}l8 10M${x + 11} ${y - 4}l8 10" stroke="${g}" stroke-width="2" stroke-linecap="round"/>` : "");
  const grains = (x, y, f, d) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="8" fill="${f}"/>` + [[-5, -2], [-1, 2], [3, -3], [6, 1], [0, -5], [-6, 3], [4, 4]].map(([a, b]) => c(x + a, y + b, 1.1, d)).join("");
  const carrot = (x, y) => [0, 5, 10].map((k) => `<rect x="${x + k}" y="${y - (k % 2) * 2}" width="3.5" height="12" rx="1.7" fill="#f08a24" transform="rotate(${k * 3 - 12} ${x + k} ${y})"/>`).join("");
  const broc = (x, y) => `<rect x="${x - 1.5}" y="${y}" width="3" height="7" rx="1.5" fill="#8cc37a"/>` + c(x - 3, y - 1, 3.4, "#2f9e44") + c(x + 3, y - 1, 3.4, "#2f9e44") + c(x, y - 4, 3.6, "#37b24d");
  const berry = (x, y, f) => c(x, y, 2.8, f) + c(x - .8, y - .8, .7, "rgba(255,255,255,.5)");
  const ART = {
    "сұлы ботқасы банан мен жаңғақпен": B(bowl("#efe0bd") + banana(24, 28) + banana(33, 26) + banana(41, 30) + nut(28, 32) + nut(37, 32) + nut(45, 27)),
    "қуырылған жұмыртқа, қара нан, қияр": plate + egg(24, 30) + egg(34, 40) + bread(38, 17) + cuc(19, 44) + cuc(27, 50),
    "сүзбе мен бал, жидек": B(bowl("#fffaf0") + [[22, 29], [28, 27], [34, 30], [40, 28], [26, 32], [37, 33]].map(([x, y]) => c(x, y, 3, "#fff", "#ddd0b6")).join("") + '<path d="M18 28q8-5 14 0t14-1" fill="none" stroke="#f2b233" stroke-width="2.5" stroke-linecap="round"/>' + berry(30, 25, "#3b3b98") + berry(42, 31, "#d6336c") + berry(24, 33, "#3b3b98")),
    "тауық төсі, қарақұмық, көкөніс салаты": plate + meat(15, 30, "#e8b27a", "#b97a45") + grains(40, 24, "#8a5a35", "#5e3b20") + cuc(36, 45) + tom(45, 41),
    "сиыр еті, күріш, бұқтырылған сәбіз": plate + meat(14, 30, "#8b3a2b", "#5c2219") + grains(40, 25, "#fbfaf5", "#e4e0d2") + carrot(33, 38),
    "жасымық сорпасы, қара нан": B(bowl("#e0a23b") + [[22, 29, "#f5deb3"], [34, 27, "#f5deb3"], [29, 32, "#f08a24"], [41, 30, "#f08a24"], [37, 32, "#f5deb3"]].map(([x, y, f]) => `<rect x="${x - 2}" y="${y - 2}" width="4" height="4" rx="1" fill="${f}"/>`).join("") + bread(39, 31)),
    "пісірілген хек пен брокколи": plate + '<path d="M13 32q12-10 26-3l6-4v14l-6-4q-14 7-26-3z" fill="#f5e6d3" stroke="#e3cdb2"/><path d="M20 30q2 3 0 6M26 29q2 4 0 8M32 29q2 4 0 8" stroke="#e3cdb2" stroke-width="1.5" fill="none"/>' + broc(40, 46) + broc(28, 48) + c(49, 29, 4, "#fde68a"),
    "көкөніс қосылған омлет": plate + '<path d="M12 33q2-13 20-13t20 13q-2 12-20 12t-20-12z" fill="#f7d774" stroke="#ebc24e"/>' + tom(25, 31) + tom(38, 35) + '<path d="M30 26l7 2M19 38l6 1M41 28l5 3" stroke="#e03131" stroke-width="2.5" stroke-linecap="round"/><path d="M33 40l6-1" stroke="#f59f00" stroke-width="2.5" stroke-linecap="round"/>',
    "тауық төсі мен бұқтырылған қырыққабат": plate + meat(15, 29, "#e8b27a", "#b97a45") + '<path d="M30 40q5-6 10 0t10 0M28 46q6-6 11 0t11-1M32 34q4-5 8 0t8 0" fill="none" stroke="#a9d47c" stroke-width="3" stroke-linecap="round"/>' + carrot(40, 18),
  };
  const none = plate + '<path d="M26 22v22M23 22v6a3 3 0 0 0 6 0v-6M40 22q-5 4-5 12h5v10" fill="none" stroke="#b8c0cc" stroke-width="2" stroke-linecap="round"/>';
  return (name) => `<svg viewBox="0 0 64 64" aria-hidden="true">${ART[String(name ?? "").trim().toLowerCase()] ?? none}</svg>`;
})();
