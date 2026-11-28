"use strict";

const electionMap = {
  year: document.querySelector("#map-year"),
  svg: document.querySelector("#election-map-svg"),
  metric: document.querySelector("#map-metric"),
  town: document.querySelector("#map-town"),
  first: document.querySelector("#map-first"),
  second: document.querySelector("#map-second"),
  place: document.querySelector("#map-place"),
  legend: document.querySelector("#map-legend"),
  caption: document.querySelector("#map-caption"),
  detail: document.querySelector("#map-detail")
};
const mapColors = {
  first: "#2c6497", second: "#b56836", neutral: "#eef1ed", tie: "#63717e",
  sequential: ["#edf4f8", "#245d90"], symbol: "#285c91"
};
const winnerColors = Object.fromEntries([
  "謝淑如", "洪子超", "吳淑娟", "蔡家豪", "洪騰明", "張國棟", "陳一惇",
  "黃淑儀", "洪雅婷", "曾温泉", "洪健興"
].map((name, index) => [name, [
  "#a97a10", "#2b7797", "#86538f", "#8b6350", "#17766c", "#a74053",
  "#4b58a0", "#a74c23", "#536d22", "#654c9c", "#406879"
][index]]));
const mapRecordsByYear = Object.fromEntries(["2026", "2022"].map(year => {
  const groups = year === "2026" ? villageGroups2026 : villageGroups;
  const records = electionMapGeometry.villages.map(geometry => {
    const {town, name} = geometry;
    const [population, households] = villagePopulation2026[town][name];
    const prior = villageGroups[town].find(village => village.name === name);
    const current = villageGroups2026[town].find(village => village.name === name);
    return {
      ...groups[town].find(village => village.name === name),
      ...geometry, population, households, prior, current,
      key: town + "/" + name
    };
  });
  return [year, records];
}));

function mapRecords() {
  return mapRecordsByYear[electionMap.year.value];
}

function selectedMapRecord() {
  return mapRecords().find(record => record.key === electionMap.place.value);
}

function svgMark(name, attributes, text) {
  const mark = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => mark.setAttribute(key, value));
  if (text !== undefined) mark.textContent = text;
  return mark;
}

function mapOptions() {
  const mode = electionMap.metric.value;
  const a = Number(electionMap.first.value);
  const b = Number(electionMap.second.value);
  const year = electionMap.year.value;
  const names = namesForYear(year);
  const first = names[a];
  const priorIndex = historicalNames.indexOf(first);
  return {mode, a, b, year, names, first, second: names[b], priorIndex};
}

function villageWinners(votes) {
  const most = Math.max(...votes);
  return votes.flatMap((vote, index) => vote === most ? [index] : []);
}

function signedPoints(value) {
  return ((value > 0 ? "+" : "") + (100 * value).toFixed(2)) + " 個百分點";
}

function mapScale(options) {
  const {mode, a, b} = options;
  const symbol = ["votes", "valid", "population"].includes(mode);
  const value = {
    change: record => record.votes[a] / record.valid - record.prior.votes[options.priorIndex] / record.prior.valid,
    margin: record => (record.votes[a] - record.votes[b]) / record.valid,
    share: record => record.votes[a] / record.valid,
    votes: record => record.votes[a],
    winner: record => villageWinners(record.votes),
    turnout: record => record.ballots / record.electors,
    valid: record => record.valid,
    population: record => record.population
  }[mode];
  const symbolUnit = mode === "population" ? " 人" : " 票";
  const format = symbol ? number => numbers.format(number) + symbolUnit : number => percentages.format(number);

  if (mode === "winner") {
    return {
      value,
      color: indices => indices.length > 1 ? mapColors.tie : winnerColors[options.names[indices[0]]],
      format: indices => indices.map(index => options.names[index]).join("、") + (indices.length > 1 ? " 並列" : ""),
      legend: [...options.names.map(name => [name, winnerColors[name]]), ["最高票並列", mapColors.tie]]
    };
  }

  if (mode === "margin" || mode === "change") {
    const highest = Math.max(...mapRecords().map(record => Math.abs(value(record))));
    const max = Math.max(0.05, Math.ceil(highest * 20) / 20);
    const colors = [mapColors.second, mapColors.neutral, mapColors.first];
    const color = chartScales.scaleLinear().domain([-max, 0, max]).range(colors).clamp(true);
    return {
      value, color, format: signedPoints,
      gradient: colors,
      labels: mode === "change"
        ? [signedPoints(-max), "持平", signedPoints(max)]
        : [options.second + " +" + Math.round(max * 100) + " 個百分點", "持平", options.first + " +" + Math.round(max * 100) + " 個百分點"]
    };
  }

  const values = mapRecords().map(value);
  const maxValue = Math.max(...values);
  if (symbol) {
    const basis = 10 ** Math.floor(Math.log10(maxValue));
    const max = Math.ceil(maxValue / basis) * basis;
    const radius = count => Math.sqrt(count / max) * 16;
    return {value, radius, format, sizes: [max / 4, max / 2, max], color: () => "#e8ece8"};
  }

  const min = mode === "turnout" ? Math.floor(Math.min(...values) * 20) / 20 : 0;
  const max = Math.ceil(maxValue * 20) / 20;
  const color = chartScales.scaleLinear().domain([min, max]).range(mapColors.sequential).clamp(true);
  return {value, color, format, gradient: mapColors.sequential, labels: [format(min), format(max)]};
}

function mapVisibleRecords() {
  const town = electionMap.town.value;
  return town ? mapRecords().filter(record => record.town === town) : mapRecords();
}

function mapViewBox() {
  const town = electionMap.town.value;
  const bounds = town ? [electionMapGeometry.towns[town].bounds] :
    Object.values(electionMapGeometry.towns).map(shape => shape.bounds);
  const minX = Math.min(...bounds.map(box => box[0]));
  const minY = Math.min(...bounds.map(box => box[1]));
  const maxX = Math.max(...bounds.map(box => box[2]));
  const maxY = Math.max(...bounds.map(box => box[3]));
  const pad = town ? 17 : 13;
  return [minX-pad, minY-pad, maxX-minX+pad*2, maxY-minY+pad*2].join(" ");
}

function mapTitle(record, scale, options) {
  const score = scale.value(record);
  if (options.mode === "margin") {
    const lead = score === 0 ? "持平" : (score > 0 ? options.first : options.second) + "領先 " + signedPoints(Math.abs(score));
    return record.name + "・" + lead;
  }
  return record.name + "・" + scale.format(score);
}

function renderMapShape(records, scale, options) {
  const land = svgMark("g", {class: "map-villages"});
  const symbols = svgMark("g", {class: "map-symbols"});
  records.forEach(record => {
    const score = scale.value(record);
    const landPath = svgMark("path", {d: record.path, fill: scale.color(score), "data-map-key": record.key});
    landPath.append(svgMark("title", {}, mapTitle(record, scale, options)));
    land.append(landPath);
    if (scale.radius && score > 0) {
      const circle = svgMark("circle", {
        cx: record.pin[0], cy: record.pin[1], r: scale.radius(score), fill: mapColors.symbol, "data-map-key": record.key
      });
      circle.append(svgMark("title", {}, mapTitle(record, scale, options)));
      symbols.append(circle);
    }
  });
  const outlines = svgMark("g", {class: "map-outlines", "aria-hidden": "true"});
  const placeNames = svgMark("g", {class: "map-town-labels", "aria-hidden": "true"});
  const town = electionMap.town.value;
  Object.entries(electionMapGeometry.towns).filter(([name]) => !town || town === name).forEach(([name, shape]) => {
    outlines.append(svgMark("path", {d: shape.path}));
    if (!town) placeNames.append(svgMark("text", {x: shape.pin[0], y: shape.pin[1]}, name));
  });
  const selection = svgMark("g", {id: "map-selection", "aria-hidden": "true"});
  electionMap.svg.setAttribute("viewBox", mapViewBox());
  electionMap.svg.replaceChildren(land, outlines, symbols, placeNames, selection);
}

function renderMapLegend(scale) {
  if (scale.legend) {
    const keys = scale.legend.map(([label, color]) => {
      const key = element("span", undefined, "map-key");
      const swatch = element("i");
      swatch.style.background = color;
      swatch.setAttribute("aria-hidden", "true");
      key.append(swatch, document.createTextNode(label));
      return key;
    });
    electionMap.legend.replaceChildren(...keys);
  } else if (scale.sizes) {
    const keys = scale.sizes.map(value => {
      const key = element("span", undefined, "map-key");
      const circle = element("i", undefined, "map-circle-key");
      const diameter = scale.radius(value) * 1.4;
      circle.style.inlineSize = circle.style.blockSize = diameter + "px";
      circle.setAttribute("aria-hidden", "true");
      key.append(circle, document.createTextNode(scale.format(value)));
      return key;
    });
    electionMap.legend.replaceChildren(...keys);
  } else {
    const ramp = element("div", undefined, "map-ramp");
    ramp.style.background = "linear-gradient(to right, " + scale.gradient.join(", ") + ")";
    ramp.setAttribute("aria-hidden", "true");
    const labels = element("div", undefined, "map-ramp-labels");
    labels.append(...scale.labels.map(label => element("span", label)));
    electionMap.legend.replaceChildren(ramp, labels);
  }
}

function renderMapDetail() {
  const record = selectedMapRecord();
  const options = mapOptions();
  const {mode, a, b, first, second, names, year, priorIndex} = options;
  const selection = document.querySelector("#map-selection");
  selection.replaceChildren(
    svgMark("path", {class: "map-selected", d: record.path}),
    svgMark("circle", {class: "map-pin", cx: record.pin[0], cy: record.pin[1], r: 4})
  );

  const votesLabel = index => numbers.format(record.votes[index]) + " 票（" + percentages.format(record.votes[index] / record.valid) + "）";
  const margin = (record.votes[a] - record.votes[b]) / record.valid;
  const showChange = mode === "change";
  const changeRows = showChange ? [
    ["2026 " + first, votesLabel(a)],
    ["2022 " + first, numbers.format(record.prior.votes[priorIndex]) + " 票（" + percentages.format(record.prior.votes[priorIndex] / record.prior.valid) + "）"]
  ] : [];
  const rows = {
    change: changeRows,
    margin: [[first, votesLabel(a)], [second, votesLabel(b)]],
    share: [[first, votesLabel(a)]],
    votes: [[first, votesLabel(a)]],
    winner: villageWinners(record.votes).map(index => [names[index], votesLabel(index)]),
    turnout: [["投票人數", numbers.format(record.ballots) + " 人"], ["選舉人數", numbers.format(record.electors) + " 人"]],
    valid: [["有效票", numbers.format(record.valid) + " 票"], ["無效票", numbers.format(record.ballots - record.valid) + " 票"]],
    population: [["戶數", numbers.format(record.households) + " 戶"]]
  }[mode];
  const headline = {
    change: showChange ? signedPoints(record.votes[a] / record.valid - record.prior.votes[priorIndex] / record.prior.valid) : "",
    margin: margin === 0 ? "兩人同票" : (margin > 0 ? first : second) + " " + signedPoints(Math.abs(margin)),
    share: percentages.format(record.votes[a] / record.valid),
    votes: numbers.format(record.votes[a]) + " 票",
    winner: "村里最高票",
    turnout: percentages.format(record.ballots / record.electors),
    valid: numbers.format(record.valid) + " 票",
    population: numbers.format(record.population) + " 人"
  }[mode];
  const footnote = mode === "population" ? "2026 年 10 月 31 日戶籍統計" :
    year + " 年・有效票 " + numbers.format(record.valid) + " ／ 投票率 " + percentages.format(record.ballots / record.electors);
  const breakdown = element("dl", undefined, "map-breakdown");
  rows.forEach(([label, value]) => {
    const row = element("div");
    row.append(element("dt", label), element("dd", value));
    breakdown.append(row);
  });
  electionMap.detail.replaceChildren(
    element("p", record.town, "map-town-name"),
    element("h3", record.name),
    element("p", headline, "map-stat"),
    breakdown,
    element("p", footnote, "caption")
  );
}

function renderPopulationTable(records) {
  const table = document.querySelector("#map-population-table");
  const body = table.querySelector("tbody");
  const rows = [...records].sort((a, b) => b.population - a.population || a.key.localeCompare(b.key, "zh-Hant-TW"));
  const summary = document.querySelector("#map-population-summary");
  const scope = electionMap.town.value || "全選區";
  const people = records.reduce((total, record) => total + record.population, 0);
  const households = records.reduce((total, record) => total + record.households, 0);
  summary.textContent = `${scope} ${records.length} 個村里・${numbers.format(people)} 人・${numbers.format(households)} 戶`;
  const nextRows = document.createDocumentFragment();
  rows.forEach(record => appendTableRow(nextRows, [
    record.name, record.town, record.current.electors, record.population, record.households, record.prior.electors
  ]));
  body.replaceChildren(nextRows);
  const footer = table.querySelector("tfoot");
  footer.replaceChildren();
  const electors2022 = records.reduce((total, record) => total + record.prior.electors, 0);
  const electors2026 = records.reduce((total, record) => total + record.current.electors, 0);
  appendTableRow(footer, ["合計", scope, electors2026, people, households, electors2022]);
}

function renderElectionMap() {
  const options = mapOptions();
  const scale = mapScale(options);
  const records = mapVisibleRecords();
  document.querySelector("#map-first-field").hidden = !["margin", "share", "votes", "change"].includes(options.mode);
  document.querySelector("#map-second-field").hidden = options.mode !== "margin";
  const notes = {
    change: "顯示 2026 得票率減去 2022 得票率，單位為百分點。可選兩屆都在本選區參選的人。",
    margin: "用同一村里的有效票算兩人得票率之差。色階以持平為中心，色深表示差距。",
    share: "顏色越深，這位候選人占該村里有效票的比例越高。",
    votes: "圓點面積與這位候選人在該村里的票數成正比。",
    winner: "顏色標示該村里得票最多的候選人。並列村里以灰色標記。",
    turnout: "投票率為該村里投票數除以選舉人數。色階以全選區村里的數值範圍設定。",
    valid: "圓點面積與該村里有效票數成正比。",
    population: "圓點面積與各村里 2026 年 10 月底的戶籍人口成正比。"
  };
  electionMap.caption.textContent = notes[options.mode];
  renderMapShape(records, scale, options);
  renderMapLegend(scale);
  renderMapDetail();
  renderPopulationTable(records);
}

function syncMapPlaces() {
  const previous = electionMap.place.value;
  electionMap.place.replaceChildren();
  const visible = mapVisibleRecords();
  Object.keys(villageGroups).forEach(town => {
    const rows = visible.filter(record => record.town === town);
    if (!rows.length) return;
    const group = element("optgroup");
    group.label = town;
    group.append(...rows.map(record => new Option(record.name, record.key)));
    electionMap.place.append(group);
  });
  const fallback = electionMap.town.value ? visible.reduce((a,b) => b.valid > a.valid ? b : a).key : "芳苑鄉/芳苑村";
  electionMap.place.value = visible.some(record => record.key === previous) ? previous : fallback;
  renderElectionMap();
}

Object.keys(villageGroups).forEach(town => electionMap.town.add(new Option(town, town)));
function refreshMapCandidates() {
  const names = namesForYear(electionMap.year.value);
  const compareYears = electionMap.metric.value === "change";
  const previous = [electionMap.first, electionMap.second].map(select => select.selectedOptions[0]?.textContent);
  [electionMap.first, electionMap.second].forEach((select, index) => {
    const options = names.flatMap((name, i) => compareYears && !historicalNames.includes(name) ? [] : [new Option(name, String(i))]);
    select.replaceChildren(...options);
    const preferred = [previous[index], index === 0 ? "洪子超" : "洪騰明"];
    const selected = preferred.map(name => options.find(option => option.textContent === name)).find(Boolean);
    select.value = (selected || options[0]).value;
  });
  if (electionMap.first.value === electionMap.second.value) {
    electionMap.second.selectedIndex = (electionMap.first.selectedIndex + 1) % electionMap.second.options.length;
  }
}
electionMap.year.addEventListener("change", () => {
  if (electionMap.year.value === "2022" && electionMap.metric.value === "change") electionMap.metric.value = "winner";
  refreshMapCandidates();
  syncMapPlaces();
});
[electionMap.first, electionMap.second].forEach((field, index, fields) => {
  field.addEventListener("change", () => {
    const other = fields[1 - index];
    if (field.value === other.value) other.selectedIndex = (field.selectedIndex + 1) % other.options.length;
    renderElectionMap();
  });
});
electionMap.metric.addEventListener("change", () => {
  if (electionMap.metric.value === "change") electionMap.year.value = "2026";
  refreshMapCandidates();
  renderElectionMap();
});
electionMap.town.addEventListener("change", syncMapPlaces);
electionMap.place.addEventListener("change", renderMapDetail);
electionMap.svg.addEventListener("click", event => {
  const shape = event.target.closest("[data-map-key]");
  if (!shape) return;
  electionMap.place.value = shape.dataset.mapKey;
  renderMapDetail();
});
document.querySelector("#map-detail-link").addEventListener("click", () => {
  const record = selectedMapRecord();
  villageYear.value = electionMap.year.value;
  villageTown.value = record.town;
  changeVillageYear();
  villageName.value = record.name;
  drawVillageDetail();
});
if (new URLSearchParams(location.search).get("map") === "population") electionMap.metric.value = "population";
refreshMapCandidates();
syncMapPlaces();
