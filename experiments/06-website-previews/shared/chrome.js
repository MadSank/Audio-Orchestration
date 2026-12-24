// The strip down the side: which preview this is, and the way to the others.
const pages = [["record.html", "the 3D record"], ["ride.html", "the night ride"], ["words.html", "the record of words"]];
const here = location.pathname.split("/").pop();
const obi = document.createElement("aside");
obi.className = "obi";
obi.innerHTML = `<b>SAICS</b><nav aria-label="Previews">${pages.map(([u, n], i) => `<a href="${u}" aria-label="Preview ${i + 1}, ${n}" ${u === here ? 'aria-current="page"' : ""}>${i + 1}</a>`).join("")}</nav>`;
document.body.append(obi);
export * from "./ui.js";
