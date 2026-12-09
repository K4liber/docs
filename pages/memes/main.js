// The manifest is generated at deploy time by pages/scripts/build_memes_manifest.py
// and lists the memes co-located in this directory, newest first.
const memes = await fetch("manifest.json", { cache: "no-store" }).then((r) => {
  if (!r.ok) throw new Error(`manifest.json: ${r.status} ${r.statusText}`);
  return r.json();
});

const groupsEl = document.getElementById("groups");
const statusEl = document.getElementById("status");

// ---------- render ----------
const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function formatDate(iso) {
  // ISO "YYYY-MM-DD" parses as UTC; build the Date from parts so the label is timezone-safe.
  const [y, m, d] = iso.split("-").map(Number);
  return DATE_FMT.format(new Date(Date.UTC(y, m - 1, d))).replace(" ", "\u00a0");
}

function render() {
  groupsEl.innerHTML = "";

  // manifest is already newest-first; group consecutive entries that share a date
  const groups = [];
  for (const item of memes) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "group";

    const heading = document.createElement("h2");
    heading.textContent = `${formatDate(group.date)} · ${group.items.length}`;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "memes";
    for (const item of group.items) {
      const link = document.createElement("a");
      link.href = item.file;
      link.target = "_blank";
      link.rel = "noopener";
      const img = document.createElement("img");
      img.src = item.file;
      img.alt = `Meme from ${formatDate(group.date)}`;
      img.loading = "lazy";
      img.decoding = "async";
      link.appendChild(img);
      list.appendChild(link);
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  statusEl.textContent = `${memes.length} memes`;
}

render();
