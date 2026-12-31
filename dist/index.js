//#region src/rt.ts
var e, t;
function n(n) {
	t = n, e = n.react;
}
//#endregion
//#region src/starting-edit.ts
var r = "none";
function i(e, t) {
	let n = e.stores.usePresetsStore.getState().presets.find((e) => e.id === t);
	if (!n) return null;
	let { processVersion: r, ...i } = structuredClone(n.params);
	return {
		params: i,
		paramBag: structuredClone(n.paramBag ?? {})
	};
}
async function a(e, t) {
	let n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t);
	if (!n || e.catalog.editedAt(t) === void 0) return null;
	let r = await e.catalog.getLook(t), i = r.params.temperature === n.exif.colorTemperature, a = {}, o = {}, s = (e) => void (a[e] = r.params[e]);
	for (let t of e.presets.fields(r.params, r.paramBag)) if (t.changed && t.scope !== "per-image") {
		for (let e of t.keys) (e !== "temperature" || !i) && s(e);
		for (let e of t.bagKeys ?? []) {
			let n = r.paramBag[e] ?? t.bagDefaults?.[e];
			n !== void 0 && (o[e] = n);
		}
	}
	return {
		params: a,
		paramBag: o
	};
}
async function o(e, t, n, r) {
	let o = n === "previous" ? "Previous shot's edit" : "Preset", s = n === "none" ? null : n === "previous" ? r && await a(e, r) : i(e, n);
	!s || Object.keys(s.params).length === 0 && Object.keys(s.paramBag).length === 0 || await e.catalog.applyParamPatches([{
		photoId: t,
		...s
	}], o);
}
function s(e, t, n) {
	let r = n.name ?? "", i = n.projectName ?? "";
	switch (t.state) {
		case "off": return "";
		case "elsewhere": return e("Paused. Open {project} to carry on.", { project: i });
		case "project-away": return e("Paused. {project} can't be found just now.", { project: i });
		case "away": return e("{name} can't be found just now. Watching carries on when it's back.", { name: r });
		case "watching": return t.last ? e("{count} photos copied, the last one {name}", {
			count: t.landed,
			name: t.last
		}) : e("Waiting for photos…");
	}
}
function c({ session: n }) {
	let i = t.i18n.useT(), { Button: a, Select: o, Toggle: c, Field: l, Section: u, Row: d, Stack: f, Text: p } = t.ui, { watch: m, watchStatus: h } = n.store(), g = t.stores.usePresetsStore((e) => e.presets), [_, v] = e.useState(null), { watcher: y } = n, b = e.useMemo(() => {
		let e = /* @__PURE__ */ new Map();
		for (let t of g) {
			let n = t.group || i("Presets"), r = e.get(n) ?? {
				title: n,
				items: []
			};
			r.items.push({
				value: t.id,
				label: t.name
			}), e.set(n, r);
		}
		return [{ items: [{
			value: r,
			label: i("None")
		}, {
			value: "previous",
			label: i("Previous shot's edit")
		}] }, ...e.values()];
	}, [g, i]), x = _ ?? s(i, h, m);
	return /* @__PURE__ */ e.createElement(u, { title: i("Watched folder") }, /* @__PURE__ */ e.createElement(f, { gap: 8 }, /* @__PURE__ */ e.createElement(d, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 80px",
		minWidth: 0
	} }, m.name ? /* @__PURE__ */ e.createElement(p, {
		truncate: !0,
		title: m.name
	}, m.name) : /* @__PURE__ */ e.createElement(p, { tone: "muted" }, i("No folder"))), /* @__PURE__ */ e.createElement(a, {
		variant: "secondary",
		size: "sm",
		disabled: m.on,
		onClick: () => {
			v(null), y.choose();
		},
		title: i("The folder your photos arrive in, from a camera maker's transfer app, Wi-Fi transfer or a synced folder. Its files are never changed.")
	}, m.name ? i("Change…") : i("Pick folder…"))), /* @__PURE__ */ e.createElement(l, { label: i("Edit for new photos") }, /* @__PURE__ */ e.createElement(o, {
		value: m.edit,
		onChange: (e) => y.setOption("edit", e),
		groups: b,
		placeholder: i("Preset not found"),
		ariaLabel: i("Edit for new photos"),
		title: i("What each new photo starts with: nothing, the edit of the shot before it without its crop and retouching, or a preset")
	})), /* @__PURE__ */ e.createElement(c, {
		checked: m.showNewest,
		onChange: (e) => y.setOption("showNewest", e),
		label: i("Show the newest shot"),
		title: i("Open each shot as it arrives: on the canvas in Develop, selected in the Library")
	}), /* @__PURE__ */ e.createElement(c, {
		checked: m.includeExisting,
		onChange: (e) => y.setOption("includeExisting", e),
		label: i("Include photos already there"),
		disabled: m.on,
		title: i("Also copy the photos in the folder when watching starts. With it off, only photos that arrive after that are copied.")
	}), /* @__PURE__ */ e.createElement(a, {
		variant: "secondary",
		full: !0,
		disabled: !m.token,
		onClick: () => {
			m.on ? y.stop() : y.start().then(v);
		},
		title: i("Copy each photo that arrives into the project, with the destination, backup and options above")
	}, m.on ? i("Stop watching") : i("Start watching")), x && /* @__PURE__ */ e.createElement(p, null, x), h.arriving.length > 0 && /* @__PURE__ */ e.createElement(p, {
		tone: "muted",
		title: h.arriving.slice(0, 10).join("\n")
	}, i("{count} files still arriving", { count: h.arriving.length })), h.problems.length > 0 && /* @__PURE__ */ e.createElement(f, { gap: 6 }, h.problems.slice(-10).map((t) => /* @__PURE__ */ e.createElement(p, {
		key: t.name,
		tone: "secondary"
	}, i("{name}: {reason}", {
		name: t.name,
		reason: t.reason
	}))), h.problems.length > 10 && /* @__PURE__ */ e.createElement(p, { tone: "secondary" }, i("and {count} more", { count: (h.problems.length - 10).toLocaleString() })))));
}
//#endregion
//#region src/settings.ts
var l = "tokenSeparator", u = {
	_: "_",
	"-": "-",
	space: " ",
	none: ""
}, d = [{
	key: l,
	label: "Separator around an added token",
	type: "select",
	default: "_",
	options: [
		{
			value: "_",
			label: "Underscore (_)"
		},
		{
			value: "-",
			label: "Hyphen (-)"
		},
		{
			value: "space",
			label: "Space"
		},
		{
			value: "none",
			label: "None"
		}
	]
}];
function f(e) {
	return u[e.get("tokenSeparator", "_")] ?? "_";
}
//#endregion
//#region src/Panel.tsx
var p = "folder";
function m(e) {
	return e === 0 ? "0 KB" : e >= 1e9 ? `${(e / 1e9).toFixed(1)} GB` : e >= 1e6 ? `${(e / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(e / 1e3))} KB`;
}
function h(e) {
	let t = 0, n = 0, r = 0;
	for (let i of e) {
		t += i.files.length, r += i.skipped;
		for (let e of i.files) n += e.file.meta.size;
	}
	return {
		files: t,
		bytes: n,
		skipped: r
	};
}
var g = /[-_ .]/;
function _(e, t, n, r, i) {
	let a = e.slice(0, n), o = e.slice(r), s = a && !g.test(a.slice(-1)) ? i : "", c = o && !g.test(o[0]) ? i : "", l = `${a}${s}${t}`;
	return {
		value: `${l}${c}${o}`,
		caret: l.length
	};
}
var v = 3e3;
function y(n, r, i) {
	let a = t.stores.useCatalogStore((e) => e.photos.length), o = r ? [r.folder, ...r.files.map((e) => e.name)].join(" ") : "", [s, c] = e.useState(null);
	return e.useEffect(() => {
		if (!r || i) return;
		let e = !0, t = () => n.landingNames(r).then((t) => e && c((e) => e?.key === o && e.name === t[0] ? e : {
			key: o,
			name: t[0]
		}), () => e && c(null));
		t();
		let a = setInterval(() => document.hidden || void t(), v);
		return window.addEventListener("focus", t), () => {
			e = !1, clearInterval(a), window.removeEventListener("focus", t);
		};
	}, [
		n,
		o,
		i,
		a
	]), r ? s?.key === o ? s.name : r.files[0].name : null;
}
function b({ session: n }) {
	let r = t.i18n.useT(), { Button: i, Select: a, TextInput: o, NumberInput: s, Toggle: l, Field: u, Section: d, ProgressBar: g, Row: v, Stack: b, Text: x } = t.ui, { options: S, cards: C, source: w, phase: T, read: E, shots: D, copy: O, running: k, stopping: A, status: j, failures: M, unreadable: N, ledgerVersion: P, captureFolder: F } = n.store(), I = e.useMemo(() => n.plan(), [
		n,
		D,
		S,
		P,
		F
	]), L = k ?? I, R = e.useRef(null), z = T === "copying", { files: B, bytes: V, skipped: H } = h(L), U = L.find((e) => e.files.length > 0), W = T !== "idle", G = y(n, U, z), K = [...C.map((e) => ({
		value: e.id,
		label: r("Card {name}", { name: e.name })
	})), ...w?.kind === "folder" ? [{
		value: p,
		label: w.name
	}] : []], ee = w?.kind === "card" ? w.id : w ? p : "", q = t.naming.tokens.map((e) => ({
		title: e.group,
		items: e.tokens.map((e) => ({
			value: e.insert,
			label: `${e.label} · ${e.sample}`
		}))
	})), J = (e) => {
		let r = S.nameTemplate, i = R.current, a = Math.min(i?.start ?? r.length, r.length), o = _(r, e, a, Math.min(Math.max(i?.end ?? a, a), r.length), f(t.settings));
		R.current = {
			start: o.caret,
			end: o.caret
		}, n.setOption("nameTemplate", o.value);
	}, Y = "";
	return w ? T === "reading" ? Y = E ? r("Reading {done} of {total}…", {
		done: E.done.toLocaleString(),
		total: E.total.toLocaleString()
	}) : r("Looking for photos…") : D && D.length === 0 ? Y = r("{name} has no photos.", { name: w.name }) : D && (Y = B > 0 ? r("{count} files to copy, {size}", {
		count: B,
		size: m(V)
	}) : r("Everything here has been copied already."), H > 0 && B > 0 && (Y += ` · ${r("{count} already copied", { count: H })}`), N > 0 && (Y += ` · ${r("{count} files couldn't be read", { count: N })}`)) : Y = C.length === 0 ? r("Put a memory card in, or choose a folder.") : r("Pick a card to copy from, or choose a folder."), /* @__PURE__ */ e.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ e.createElement(b, { gap: 12 }, /* @__PURE__ */ e.createElement(d, {
		title: r("Source"),
		right: /* @__PURE__ */ e.createElement(i, {
			variant: "ghost",
			size: "sm",
			disabled: !w || W,
			onClick: () => n.rescan(),
			title: r("Look at the source again")
		}, r("Rescan"))
	}, /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(v, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 120px",
		minWidth: 0
	} }, /* @__PURE__ */ e.createElement(a, {
		value: ee,
		onChange: (e) => e !== p && n.chooseCard(e),
		options: K,
		placeholder: C.length > 0 ? r("Pick a card") : r("No card"),
		disabled: z || K.length === 0,
		ariaLabel: r("Source")
	})), /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: z,
		onClick: () => void n.chooseFolder(),
		title: r("Copy from a folder instead of a card")
	}, r("Choose folder…"))), T === "reading" && /* @__PURE__ */ e.createElement(g, {
		value: E && E.total > 0 ? E.done / E.total : 0,
		label: r("Reading the card")
	}), Y && /* @__PURE__ */ e.createElement(x, { tone: "muted" }, Y))), /* @__PURE__ */ e.createElement(d, { title: r("Destination") }, /* @__PURE__ */ e.createElement(b, { gap: 8 }, /* @__PURE__ */ e.createElement(u, { label: r("Project folder") }, /* @__PURE__ */ e.createElement(o, {
		value: S.folderTemplate,
		onChange: (e) => n.setOption("folderTemplate", e),
		disabled: z,
		"aria-label": r("Project folder"),
		title: r("The folder in the project each photo goes to, \"/\" between folders. Empty for the project's own folder. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.")
	})), /* @__PURE__ */ e.createElement(u, { label: r("File name") }, /* @__PURE__ */ e.createElement(b, { gap: 4 }, /* @__PURE__ */ e.createElement(o, {
		value: S.nameTemplate,
		onChange: (e) => n.setOption("nameTemplate", e),
		onSelect: (e) => {
			let t = e.currentTarget, n = t.selectionStart ?? t.value.length;
			R.current = {
				start: n,
				end: t.selectionEnd ?? n
			};
		},
		disabled: z,
		"aria-label": r("File name"),
		title: r("Each photo's new name, without its extension. {name} keeps the card's name as it is. A RAW and its JPEG get one name. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.")
	}), /* @__PURE__ */ e.createElement(a, {
		value: "",
		onChange: J,
		groups: q,
		placeholder: r("Add a token…"),
		disabled: z,
		ariaLabel: r("Add a token to the file name")
	}))), /* @__PURE__ */ e.createElement(u, { label: r("Start number") }, /* @__PURE__ */ e.createElement(v, {
		gap: 12,
		align: "center"
	}, /* @__PURE__ */ e.createElement(s, {
		value: S.seqStart,
		onChange: (e) => n.setOption("seqStart", Math.max(0, Math.round(e))),
		min: 0,
		disabled: z,
		"aria-label": r("Start number"),
		title: r("What {seq} and {letter} count from (1 is a)")
	}), /* @__PURE__ */ e.createElement(l, {
		checked: S.continueNumbering,
		onChange: (e) => n.setOption("continueNumbering", e),
		label: r("Continue"),
		ariaLabel: r("Continue numbering"),
		disabled: z,
		title: r("After an ingest, the start number moves on past the numbers it used")
	}))), U && G && /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		title: r("Where the first photo will go: {path}", { path: [U.folder, G].filter(Boolean).join("/") })
	}, U.folder && /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		truncate: !0
	}, U.folder, "/"), /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		truncate: !0
	}, G)))), /* @__PURE__ */ e.createElement(d, { title: r("Backup") }, /* @__PURE__ */ e.createElement(v, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 80px",
		minWidth: 0
	} }, S.backupName ? /* @__PURE__ */ e.createElement(x, {
		truncate: !0,
		title: S.backupName
	}, S.backupName) : /* @__PURE__ */ e.createElement(x, { tone: "muted" }, r("None"))), /* @__PURE__ */ e.createElement(v, { gap: 6 }, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: z,
		onClick: () => void n.chooseBackup(),
		title: r("A second folder, on another drive, that gets a copy of every file as it is copied")
	}, S.backupName ? r("Change…") : r("Choose…")), S.backupName && /* @__PURE__ */ e.createElement(i, {
		variant: "ghost",
		size: "sm",
		disabled: z,
		onClick: () => void n.clearBackup()
	}, r("Remove"))))), /* @__PURE__ */ e.createElement(d, { title: r("Options") }, /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(l, {
		checked: S.verify,
		onChange: (e) => n.setOption("verify", e),
		label: r("Verify copies"),
		disabled: z,
		title: r("Read every copy back and compare it with the card. Slower.")
	}), /* @__PURE__ */ e.createElement(l, {
		checked: S.skipIngested,
		onChange: (e) => n.setOption("skipIngested", e),
		label: r("Skip files already copied"),
		disabled: z,
		title: r("Files copied off a card before are left out, so putting a card in again copies only what is new")
	}), /* @__PURE__ */ e.createElement(l, {
		checked: S.offerOnInsert,
		onChange: (e) => n.setOption("offerOnInsert", e),
		label: r("Offer new cards"),
		disabled: z,
		title: r("When a card is put in, make it the source and say so")
	}), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: W || n.ingestedCount() === 0,
		onClick: () => n.forgetIngested(),
		title: r("Forget which files were copied before, so they can be copied again")
	}, r("Forget copied files"))))), /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(i, {
		variant: "primary",
		full: !0,
		disabled: W || B === 0,
		onClick: () => void n.start()
	}, B > 0 ? r("Copy {count} files", { count: B }) : r("Copy")), z && /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: A,
		onClick: () => n.cancel(),
		title: r("Stop after the photo being copied")
	}, r("Stop"))), O && /* @__PURE__ */ e.createElement(g, {
		value: O.bytesTotal > 0 ? O.bytesDone / O.bytesTotal : 0,
		label: r("Copying")
	}), O && /* @__PURE__ */ e.createElement(x, { tone: "muted" }, r("{done} of {count} files, {bytesDone} of {bytesTotal}", {
		done: O.filesDone.toLocaleString(),
		count: O.filesTotal,
		bytesDone: m(O.bytesDone),
		bytesTotal: m(O.bytesTotal)
	})), j && /* @__PURE__ */ e.createElement(x, null, j), M.length > 0 && /* @__PURE__ */ e.createElement(b, { gap: 6 }, M.slice(0, 20).map((t, n) => /* @__PURE__ */ e.createElement(x, {
		key: `${t.name}-${n}`,
		tone: "secondary"
	}, r("{name}: {reason}", {
		name: t.name,
		reason: t.reason
	}))), M.length > 20 && /* @__PURE__ */ e.createElement(x, { tone: "secondary" }, r("and {count} more", { count: (M.length - 20).toLocaleString() })))), /* @__PURE__ */ e.createElement(c, { session: n })));
}
//#endregion
//#region src/text.ts
var x = {
	"{count} files to copy, {size}": {
		one: "{count} file to copy, {size}",
		other: "{count} files to copy, {size}"
	},
	"{count} files couldn't be read": {
		one: "{count} file couldn't be read",
		other: "{count} files couldn't be read"
	},
	"Copy {count} files": {
		one: "Copy {count} file",
		other: "Copy {count} files"
	},
	"{done} of {count} files, {bytesDone} of {bytesTotal}": {
		one: "{done} of {count} file, {bytesDone} of {bytesTotal}",
		other: "{done} of {count} files, {bytesDone} of {bytesTotal}"
	},
	"Copied {count} files.": {
		one: "Copied {count} file.",
		other: "Copied {count} files."
	},
	"{count} files couldn't be copied.": {
		one: "{count} file couldn't be copied.",
		other: "{count} files couldn't be copied."
	},
	"{count} files weren't backed up.": {
		one: "{count} file wasn't backed up.",
		other: "{count} files weren't backed up."
	},
	"{count} photos copied, the last one {name}": {
		one: "{count} photo copied: {name}",
		other: "{count} photos copied, the last one {name}"
	},
	"{count} files still arriving": {
		one: "{count} file still arriving",
		other: "{count} files still arriving"
	}
}, S = new Intl.PluralRules("en"), C = (e, t) => {
	let n = t?.count, r = Object.hasOwn(x, e) ? x[e] : void 0;
	return (r && typeof n == "number" ? S.select(n) === "one" ? r.one : r.other : e).replace(/\{(\w+)\}/g, (e, n) => t?.[n] === void 0 ? e : String(t[n]));
}, w = (e) => e instanceof Error ? e.message : String(e);
async function T(e, t) {
	if (!t || e.size !== t.size) return !1;
	let [n, r] = await Promise.all([e.arrayBuffer(), t.arrayBuffer()]), i = new Uint8Array(n), a = new Uint8Array(r);
	for (let e = 0; e < i.length; e++) if (i[e] !== a[e]) return !1;
	return !0;
}
async function E(e, t) {
	let n = e;
	for (let e of t.split("/").filter(Boolean)) n = await n.getDirectoryHandle(e, { create: !0 });
	return n;
}
async function D(e, t, n, r, i, a, o, s) {
	try {
		let c = await E(e, t);
		if (await o(c, n)) return n === r ? s("A file of that name is already in the backup folder, so it wasn't backed up.") : s("“{name}” is already in the backup folder, so it wasn't backed up.", { name: n });
		let l = await c.getFileHandle(n, { create: !0 }), u = await l.createWritable();
		return await u.write(i), await u.close(), a && !await T(i, await l.getFile()) ? s("The backup copy didn't match the original.") : null;
	} catch (e) {
		return s("Couldn't back it up: {error}", { error: w(e) });
	}
}
async function O(e, t) {
	let n = t.t ?? C, r = e.filter((e) => e.files.length > 0), i = {
		filesDone: 0,
		filesTotal: r.reduce((e, t) => e + t.files.length, 0),
		bytesDone: 0,
		bytesTotal: r.reduce((e, t) => e + t.files.reduce((e, t) => e + t.file.meta.size, 0), 0)
	}, a = {
		copied: 0,
		shotsDone: 0,
		shotsCopied: 0,
		landed: [],
		failures: [],
		notBackedUp: [],
		cancelled: !1
	}, o = (e, t) => a.failures.push({
		name: e,
		reason: t
	});
	t.onProgress?.({ ...i });
	for (let e of r) {
		if (t.signal?.aborted) {
			a.cancelled = !0;
			break;
		}
		let r = [];
		for (let { file: t, key: i, name: a, data: s } of e.files) try {
			r.push({
				name: a,
				key: i,
				source: t.name,
				data: s ?? await t.handle.getFile()
			});
		} catch (e) {
			o(t.name, n("Couldn't read the original: {error}", { error: w(e) }));
		}
		let s = r.length > 0 ? await t.importFiles(r.map(({ name: e, data: t }) => ({
			name: e,
			data: t
		})), {
			folder: e.folder || void 0,
			unique: !e.joins
		}) : [], c = [];
		for (let [i, l] of s.entries()) {
			let { source: s, key: u, data: d } = r[i];
			if ("error" in l) {
				o(s, l.error);
				continue;
			}
			let f = l.savedAs ?? l.name;
			if (t.verify && !await T(d, await t.readImported(l.id).catch(() => null))) {
				o(s, n("The copy in the project didn't match the original."));
				continue;
			}
			c.push({
				key: u,
				id: l.id,
				savedAs: f
			});
			let p = t.backup ? await D(t.backup, e.folder, f, s, d, t.verify, t.backupHolds, n) : null;
			p && a.notBackedUp.push({
				name: s,
				reason: p
			});
		}
		c.length > 0 && (t.remember(c.map((e) => e.key)), a.landed.push(...c), a.shotsCopied++), a.copied += c.length, a.shotsDone++, i.filesDone += e.files.length, i.bytesDone += e.files.reduce((e, t) => e + t.file.meta.size, 0), t.onProgress?.({ ...i });
	}
	return t.signal?.aborted && (a.cancelled = !0), a;
}
//#endregion
//#region src/ledger.ts
var k = "ingested", A = 5e4;
function j(e) {
	let t = 3735928559, n = 1103547991;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 2654435761), n = Math.imul(n ^ i, 1597334677);
	}
	return t = Math.imul(t ^ t >>> 16, 2246822507) ^ Math.imul(n ^ n >>> 13, 3266489909), n = Math.imul(n ^ n >>> 16, 2246822507) ^ Math.imul(t ^ t >>> 13, 3266489909), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function M(e) {
	let { exif: t } = e, n = t.dateTimeOriginal ? `${t.dateTimeOriginal}.${t.subSecTimeOriginal ?? ""}` : `m${e.modified ?? ""}`;
	return j([
		e.name.toLowerCase(),
		e.size,
		n,
		t.bodySerial ?? "",
		t.cameraModel ?? ""
	].join("\0"));
}
function N(e) {
	let t = () => {
		let t = e.get(k, []);
		return new Set(Array.isArray(t) ? t.filter((e) => typeof e == "string") : []);
	}, n = t(), r = () => e.set(k, [...n]);
	return {
		has: (e) => n.has(e),
		add(e) {
			let t = !1;
			for (let r of e) n.has(r) || (n.add(r), t = !0);
			if (!t) return;
			let i = n.size - A;
			if (i > 0) {
				let e = 0;
				for (let t of n) {
					if (e++ >= i) break;
					n.delete(t);
				}
			}
			r();
		},
		clear() {
			n.clear(), r();
		},
		size: () => n.size,
		reload() {
			n = t();
		}
	};
}
//#endregion
//#region src/lock.ts
var P = "card-ingest.watch";
async function F(e, t) {
	await navigator.locks.request(P, { signal: t }, e);
}
//#endregion
//#region src/plan.ts
function I(e) {
	let t = e.lastIndexOf(".");
	return t > 0 ? {
		base: e.slice(0, t),
		ext: e.slice(t)
	} : {
		base: e,
		ext: ""
	};
}
var L = (e, t) => e < t ? -1 : +(e > t);
async function R(e) {
	for await (let t of e.values()) if (t.kind === "directory" && t.name.toUpperCase() === "DCIM") return t;
	return null;
}
async function z(e, t) {
	let n = t.dcim ? await R(e) : null, r = [], i = async (e, n) => {
		for await (let a of e.values()) a.name.startsWith(".") || (a.kind === "directory" ? await i(a, n ? `${n}/${a.name}` : a.name) : t.isSupported(a.name) && r.push({
			handle: a,
			dir: n,
			name: a.name
		}));
	};
	return await i(n ?? e, n ? n.name : ""), r.sort((e, t) => L(e.dir, t.dir) || L(e.name, t.name));
}
async function B(e, t, n, r) {
	let i = [], a = [];
	for (let [o, s] of e.entries()) {
		if (r?.aborted) return {
			read: i,
			unreadable: a,
			cancelled: !0
		};
		let e = await t(s.handle);
		e ? i.push({
			...s,
			meta: e
		}) : a.push(s), n?.(o + 1);
	}
	return {
		read: i,
		unreadable: a,
		cancelled: r?.aborted ?? !1
	};
}
function V(e, t) {
	if (t === void 0) return [Infinity, 0];
	let n = (e.subSecTimeOriginal ?? "").replace(/\D/g, "");
	return [Math.floor(t / 1e3), n ? Number(`0.${n}`) : 0];
}
function H(e) {
	return [...e].sort((e, t) => Number(!e.meta.exif.dateTimeOriginal) - Number(!t.meta.exif.dateTimeOriginal) || t.meta.size - e.meta.size)[0];
}
function U(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = `${n.dir}\0${I(n.name).base.toLowerCase()}`, r = t.get(e);
		r ? r.push(n) : t.set(e, [n]);
	}
	return [...t.values()].map((e) => {
		let t = [...e].sort((e, t) => L(e.name, t.name)), n = H(t);
		return {
			dir: n.dir,
			base: I(n.name).base,
			files: t,
			lead: n
		};
	}).sort((e, t) => {
		let [n, r] = V(e.lead.meta.exif, e.lead.meta.dateCreated), [i, a] = V(t.lead.meta.exif, t.lead.meta.dateCreated);
		return n - i || r - a || L(e.dir, t.dir) || L(e.base, t.base);
	});
}
var W = /\{name(?::[^}]*)?\}/gi, G = "";
function K(e, t, n, r, i) {
	return e.render(t.replace(W, G), n, r).split(G).join(i);
}
function ee(e) {
	let { lead: t } = e;
	return {
		filename: t.name,
		exif: t.meta.exif,
		dateCreated: t.meta.dateCreated,
		folderName: e.dir.split("/").pop() ?? ""
	};
}
function q(e, t, n, r) {
	let i = Math.max(0, t.seqStart - 1), a = i;
	return e.map((e) => {
		let o = e.files.map((e) => ({
			file: e,
			key: M({
				name: e.name,
				size: e.meta.size,
				exif: e.meta.exif,
				modified: e.meta.dateCreated
			})
		})).filter(({ key: e }) => !r(e)), s = ee(e), c = {
			index: a,
			seqStart: t.seqStart - i
		}, l = K(n, t.nameTemplate, s, c, e.base) || e.base, u = n.renderFolder(t.folderTemplate, s, c), d = [t.baseFolder ?? "", u].filter(Boolean).join("/");
		return o.length > 0 && a++, {
			shot: e,
			folder: d,
			files: o.map(({ file: e, key: t }) => ({
				file: e,
				key: t,
				name: `${l}${I(e.name).ext}`
			})),
			skipped: e.files.length - o.length
		};
	});
}
function J(e) {
	return /\{(?:seq|letter)(?::[^}]*)?\}/i.test(e);
}
var Y = 9999;
function te(e, t) {
	if (t === 1) return e;
	let { base: n, ext: r } = I(e);
	return `${n}-${t}${r}`;
}
async function ne(e, t) {
	for (let n = 1; n <= Y; n++) {
		let r = e.map((e) => te(e, n)), i = !0;
		for (let e of r) if (await t(e) || await t(`${I(e).base}.xmp`)) {
			i = !1;
			break;
		}
		if (i) return r;
	}
	return [...e];
}
//#endregion
//#region src/watched-files.ts
var re = 900, X = 50, ie = 8, ae = (e, t) => e.path < t.path ? -1 : +(e.path > t.path);
async function oe(e, t) {
	let n = [], r = async (e, i) => {
		for await (let a of e.values()) {
			if (a.name.startsWith(".")) continue;
			let o = i ? `${i}/${a.name}` : a.name;
			a.kind === "directory" ? await r(a, o) : t(a.name) && n.push({
				handle: a,
				folder: e,
				dir: i,
				name: a.name,
				path: o
			});
		}
	};
	return await r(e, ""), n.sort(ae);
}
var se = (e, t) => j([
	e,
	t.size,
	t.modified
].join("\0"));
async function ce(e, t) {
	let n = 0;
	await Promise.all(Array.from({ length: Math.min(ie, e.length) }, async () => {
		for (; n < e.length;) await t(e[n++]);
	}));
}
var le = 3e3, ue = 3e4;
function de(e) {
	let t = /* @__PURE__ */ new Map(), n = 0;
	async function r(t) {
		try {
			return await e.info(t.folder, t.name);
		} catch {
			return "held";
		}
	}
	return {
		async look(i) {
			let a = new Set(i.map((e) => e.path));
			for (let e of t.keys()) a.has(e) || t.delete(e);
			let o = i.filter((e) => t.get(e.path)?.done), s = o.length <= X ? o : Array.from({ length: X }, (e, t) => o[(n + t) % o.length]);
			n = o.length > 0 ? (n + X) % o.length : 0;
			let c = [];
			return await ce([...i.filter((e) => !t.get(e.path)?.done), ...s], async (n) => {
				let i = await r(n);
				if (i === null) return void t.delete(n.path);
				let a = e.now(), o = i === "held" ? "" : `${i.size}|${i.modified}`, s = t.get(n.path);
				if (!s || s.state !== o) {
					let r = i === "held" ? "" : se(n.path, i);
					t.set(n.path, {
						name: n.name,
						state: o,
						key: r,
						at: a,
						notBefore: 0,
						tries: 0,
						done: r !== "" && e.seen.has(r)
					});
				} else s.done || i === "held" || i.size === 0 || a - s.at >= re && a >= s.notBefore && c.push(n);
			}), c.sort(ae);
		},
		async passOver(t) {
			let n = [];
			await ce(t, async (e) => {
				let t = await r(e);
				t !== null && t !== "held" && n.push(se(e.path, t));
			}), e.seen.add(n);
		},
		done(n) {
			let r = t.get(n.path);
			r && (r.done = !0, r.key && e.seen.add([r.key]));
		},
		later(n, r) {
			let i = t.get(n.path);
			return !i || (i.tries++, r !== void 0 && i.tries >= r ? (i.done = !0, !1) : (i.notBefore = e.now() + Math.min(ue, le * 2 ** (i.tries - 1)), !0));
		},
		stillFor(n) {
			let r = t.get(n.path);
			return r ? e.now() - r.at : 0;
		},
		waiting: () => [...t.values()].filter((e) => !e.done).map((e) => e.name),
		clear: () => t.clear()
	};
}
var fe = 65536;
function pe(e) {
	if (e.length === 0) return !0;
	for (let t = e.length - 1; t >= Math.max(0, e.length - fe); t--) if (e[t] !== 0) return !1;
	return !0;
}
function me(e) {
	let t = 2;
	for (; t + 4 <= e.byteLength;) {
		if (e.getUint8(t) !== 255) return t;
		let n = e.getUint8(t + 1);
		if (n === 255) t++;
		else if (n === 218) return t + 2 + e.getUint16(t + 2);
		else t += 2 + e.getUint16(t + 2);
	}
	return -1;
}
function he(e, t) {
	let n = me(t);
	if (n < 0) return !1;
	for (let t = e.length - 2; t >= n; t--) if (e[t] === 255 && e[t + 1] === 217) return !0;
	return !1;
}
var ge = {
	1: 1,
	2: 1,
	3: 2,
	4: 4,
	5: 8,
	6: 1,
	7: 1,
	8: 2,
	9: 4,
	10: 8,
	11: 4,
	12: 8,
	13: 4
}, _e = [
	[273, 279],
	[324, 325],
	[513, 514]
], ve = 330, ye = 64;
function be(e, t) {
	let n = e.byteLength, r = [e.getUint32(4, t)], i = /* @__PURE__ */ new Set();
	for (; r.length > 0 && i.size < ye;) {
		let a = r.shift();
		if (a === 0 || i.has(a)) continue;
		if (i.add(a), a + 2 > n) return !1;
		let o = e.getUint16(a, t), s = a + 2 + o * 12;
		if (s > n) return !1;
		let c = /* @__PURE__ */ new Map();
		for (let r = 0; r < o; r++) {
			let i = a + 2 + r * 12, o = e.getUint16(i, t), s = e.getUint16(i + 2, t), l = e.getUint32(i + 4, t), u = (ge[s] ?? 1) * l, d = u <= 4 ? i + 8 : e.getUint32(i + 8, t);
			if (!(!(o === ve || _e.some((e) => e.some((e) => e === o))) || s !== 3 && s !== 4 && s !== 13)) {
				if (d + u > n) return !1;
				c.set(o, Array.from({ length: l }, (n, r) => s === 3 ? e.getUint16(d + r * 2, t) : e.getUint32(d + r * 4, t)));
			}
		}
		for (let [e, t] of _e) {
			let r = c.get(e) ?? [], i = c.get(t) ?? [];
			if (r.length === i.length && r.some((e, t) => e + i[t] > n)) return !1;
		}
		r.push(...c.get(ve) ?? []), s + 4 <= n && r.push(e.getUint32(s, t));
	}
	return !0;
}
function xe(e) {
	let t = 0;
	for (; t + 8 <= e.byteLength;) {
		let n = e.getUint32(t);
		if (n === 0) return !0;
		if (n === 1) {
			if (t + 16 > e.byteLength) return !1;
			n = Number(e.getBigUint64(t + 8));
		}
		if (n < 8) return !0;
		t += n;
	}
	return t === e.byteLength;
}
function Se(e) {
	return e.byteLength < 108 ? !1 : [
		84,
		92,
		100
	].every((t) => e.getUint32(t) + e.getUint32(t + 4) <= e.byteLength);
}
var Z = (e, t, n) => String.fromCharCode(...e.subarray(t, n));
async function Ce(e) {
	let t = await e.arrayBuffer(), n = new Uint8Array(t);
	if (pe(n) || n.length < 16) return !1;
	let r = new DataView(t);
	if (r.getUint16(0) === 65496) return he(n, r);
	let i = Z(n, 0, 2), a = i === "II";
	return (a || i === "MM") && r.getUint16(2, a) === 42 ? be(r, a) : Z(n, 4, 8) === "ftyp" ? xe(r) : Z(n, 0, 15) === "FUJIFILMCCD-RAW" ? Se(r) : null;
}
//#endregion
//#region src/watch.ts
var we = "watch", Q = "watchLog", Te = "card-ingest.watch", Ee = {
	token: null,
	name: null,
	on: !1,
	project: null,
	projectName: null,
	includeExisting: !1,
	showNewest: !0,
	edit: r
}, De = {
	fresh: !0,
	seen: [],
	shots: [],
	used: 0,
	last: {}
}, $ = {
	state: "off",
	landed: 0,
	last: null,
	arriving: [],
	problems: []
}, Oe = 1e3, ke = 5e3, Ae = 15e3, je = 40, Me = 1e4, Ne = 3, Pe = (e) => typeof e == "object" && !!e;
async function Fe(e, t, n) {
	let [r, i] = [e.project.pathOf(t), e.project.pathOf(n)];
	if (r === null || i === null) return await t.resolve(n) !== null || await n.resolve(t) !== null;
	let a = (e) => {
		let t = `${e.replace(/\\/g, "/").replace(/\/+$/, "")}/`;
		return /^([a-z]:|\/\/)/i.test(t) ? t.toLowerCase() : t;
	}, [o, s] = [a(r), a(i)];
	return o.startsWith(s) || s.startsWith(o);
}
var Ie = (e) => {
	let { dateTimeOriginal: t, subSecTimeOriginal: n } = e.meta.exif;
	return t ? `${t}.${n ?? ""}` : "";
};
function Le(e, t) {
	let [n, r] = e.split("."), [i, a] = t.split(".");
	return n === i && (r === a || !r || !a);
}
var Re = (e) => I(e).ext.toLowerCase();
function ze(e, t) {
	let { t: n, ledger: r } = t, { useCatalogStore: i, useProjectStore: a } = e.stores;
	e.variables.register(Te, {
		initial: $,
		description: "What Card Ingest's watched folder is doing: its state, the photos copied, the files still arriving and any it couldn't copy."
	});
	let s = () => {
		let t = e.settings.get(we, {});
		return {
			...Ee,
			...Pe(t) ? t : {}
		};
	}, c = (t) => e.settings.set(we, {
		...s(),
		...t
	}), l = null, u = $, d = (t) => {
		let n = {
			...u,
			...t
		};
		JSON.stringify(n) !== JSON.stringify(u) && (u = n, e.variables.update(Te, () => n));
	}, f = !1, p = null, m = null, h = (t) => {
		f ? p = t : (p = null, i.getState().select(t), m = {
			id: t,
			edited: e.catalog.editedAt(t)
		});
	}, g = () => void (f = !0), _ = () => {
		f = !1, p && setTimeout(() => p && !f && h(p), 0);
	};
	window.addEventListener("pointerdown", g, !0), window.addEventListener("pointerup", _, !0), window.addEventListener("pointercancel", _, !0);
	let v = () => {
		let { root: t } = a.getState();
		return t && (e.project.pathOf(t) ?? t.name);
	};
	async function y(c) {
		let l = e.settings.get(Q, {}), f = {
			...De,
			...Pe(l) ? structuredClone(l) : {}
		}, p = new Set(f.seen), g = () => {
			f.seen = [...p].slice(-2e4), e.settings.set(Q, f);
		}, _ = de({
			info: e.project.fileInfo,
			seen: {
				has: (e) => p.has(e),
				add: (e) => {
					for (let t of e) p.add(t);
				}
			},
			now: Date.now
		}), y = {}, b = (e) => {
			y[e]?.close(), delete y[e];
		}, x = null, S = (e, t) => d({ problems: [...u.problems.filter((t) => t.name !== e), {
			name: e,
			reason: t
		}].slice(-50) }), C = (e) => {
			u.problems.some((t) => t.name === e) && d({ problems: u.problems.filter((t) => t.name !== e) });
		}, w = () => v() === s().project ? a.getState().folderAway ? "project-away" : null : "elsewhere";
		async function E() {
			let r = await t.openBackup().catch(() => n("The backup folder can't be opened just now. Try again in a moment."));
			return typeof r == "string" ? (y.backup ??= e.ui.notify({
				message: n("New photos aren't being backed up. {reason}", { reason: r }),
				tone: "warning"
			}), null) : (b("backup"), r);
		}
		function D(e) {
			let t = `${e.dir}/${e.base}`.toLowerCase(), n = Ie(e.lead);
			return f.shots.filter((r) => r.from === t && Le(r.taken, n) && !e.files.some((e) => r.exts.includes(Re(e.name)))).at(-1);
		}
		async function k(t) {
			let n = a.getState().root;
			for (let r of t.split("/").filter(Boolean)) {
				if (!n || !await e.project.holds(n, r, { caseInsensitive: !0 })) return null;
				n = await n.getDirectoryHandle(r);
			}
			return n;
		}
		async function A(t, { name: n, data: r }) {
			return !t || !r || (await e.project.fileInfo(t, n).catch(() => null))?.size !== r.size ? !1 : T(r, await (await t.getFileHandle(n)).getFile());
		}
		async function j(i, a, o) {
			let { folderTemplate: s, nameTemplate: c, seqStart: l, skipIngested: u, verify: d } = t.options(), p = l + f.used, [m] = q([i], {
				folderTemplate: s,
				nameTemplate: c,
				seqStart: p,
				baseFolder: t.captureFolder() ?? ""
			}, e.naming, u ? r.has : () => !1), h = new Set(m.files.map((e) => e.file));
			for (let e of i.files) h.has(e) || _.done(a.get(e));
			let v = [];
			for (let e of m.files) {
				let t = a.get(e.file), n = await e.file.handle.getFile().catch(() => null);
				n !== null && n.size === e.file.meta.size && (await Ce(n) ?? _.stillFor(t) >= Me) ? v.push({
					...e,
					data: n
				}) : _.later(t);
			}
			if (v.length === 0) return;
			let y = D(i), b = y?.folder ?? m.folder, x = await k(b), T = y ? v.map((e) => ({
				...e,
				name: y.base + I(e.name).ext
			})) : v, E = [];
			for (let e of T) await A(x, e) && E.push(e);
			if (E.length > 0) {
				r.add(E.map((e) => e.key));
				for (let e of E) _.done(a.get(e.file));
				T = T.filter((e) => !E.includes(e));
			}
			let j = y !== void 0 || E.length > 0;
			if (j && x) for (let t of T) await e.project.holds(x, t.name, { caseInsensitive: !0 }) && (j = !1);
			let P = [];
			if (T.length > 0) {
				let i = await O([{
					...m,
					folder: b,
					files: T,
					joins: j
				}], {
					importFiles: e.library.importFiles,
					readImported: t.readImported,
					backup: o,
					backupHolds: (t, n) => e.project.holds(t, n, { caseInsensitive: !0 }),
					verify: d,
					remember: (e) => {
						r.add(e), t.ledgerChanged();
					},
					t: n
				});
				P.push(...i.landed);
				let s = new Set(i.landed.map((e) => e.key));
				for (let { file: e, key: t } of T) {
					let r = a.get(e);
					s.has(t) ? (_.done(r), C(e.name)) : !w() && !_.later(r, Ne) && S(e.name, i.failures.find((t) => t.name === e.name)?.reason ?? n("It couldn't be copied."));
				}
				for (let e of i.notBackedUp) S(e.name, e.reason);
			}
			let F = [...E.map((e) => e.name), ...P.map((e) => e.savedAs)];
			F.length > 0 && (M(i, y, b, F, P.map((e) => e.id)), !y && (J(s) || J(c)) && (t.options().continueNumbering ? t.countShot() : f.used++)), P.length > 0 && await N(y, P), g();
		}
		function M(e, t, n, r, i) {
			let a = r.map(Re);
			if (t) {
				t.exts.push(...a), t.ids.push(...i);
				return;
			}
			let o = `${e.dir}/${e.base}`.toLowerCase();
			f.shots = [...f.shots, {
				from: o,
				taken: Ie(e.lead),
				folder: n,
				base: I(r[0]).base,
				exts: a,
				ids: i
			}].slice(-500);
		}
		async function N(t, r) {
			let { edit: a, showNewest: c } = s();
			for (let t of r) {
				let r = e.library.isRawName(t.savedAs) ? "raw" : "other";
				try {
					await o(e, t.id, a, f.last[r] ?? null);
				} catch (e) {
					S(t.savedAs, n("Its edit couldn't be applied: {reason}", { reason: e instanceof Error ? e.message : String(e) }));
				}
				f.last[r] = t.id;
			}
			let l = r.find((t) => e.library.isRawName(t.savedAs)) ?? r[0];
			d({
				landed: u.landed + r.length,
				last: l.savedAs
			}), c && (t ? m !== null && t.ids.includes(m.id) && i.getState().activePhotoId === m.id && e.library.isRawName(l.savedAs) && e.catalog.editedAt(m.id) === m.edited && (x = l.id) : x = l.id);
		}
		async function P() {
			let { token: r, name: i, includeExisting: a } = s(), o = Date.now(), l = w();
			if (l) return d({ state: l }), Oe;
			let u;
			try {
				let t = r ? await e.project.openKeptDirectory(r, { toRead: !0 }) : { problem: "unknown" };
				if ("problem" in t) throw Error(t.problem);
				u = await oe(t.folder, e.library.isSupportedName);
			} catch {
				return c.aborted ? 0 : (d({ state: "away" }), y.away ??= e.ui.notify({
					message: n("{name} can't be found just now. Watching carries on when it's back.", { name: i ?? "" }),
					tone: "warning"
				}), ke);
			}
			if (c.aborted) return 0;
			b("away"), f.fresh && (a || await _.passOver(u), f.fresh = !1, g());
			let p = t.copying() ? [] : (await _.look(u)).slice(0, 80);
			if (c.aborted) return 0;
			d({
				state: "watching",
				arriving: _.waiting()
			});
			let m = /* @__PURE__ */ new Map();
			for (let t of p) {
				let n = await e.library.readMetadata(t.handle).catch(() => null);
				n ? m.set({
					...t,
					meta: n
				}, t) : _.later(t);
			}
			let v = U([...m.keys()]).slice(0, je), S = v.length > 0 ? await E() : null;
			x = null;
			for (let e of v) {
				if (c.aborted || w() || t.copying()) break;
				await j(e, m, S), d({ arriving: _.waiting() });
			}
			return x !== null && h(x), p.length > 0 ? 0 : Math.min(Ae, Math.max(Oe, 2 * (Date.now() - o)));
		}
		try {
			for (; !c.aborted;) {
				let e = await P().catch((e) => (console.error("[card-ingest] a look at the watched folder failed:", e), ke));
				await new Promise((t) => {
					let n = setTimeout(r, e);
					function r() {
						clearTimeout(n), c.removeEventListener("abort", r), t();
					}
					c.aborted ? r() : c.addEventListener("abort", r);
				});
			}
		} finally {
			b("away"), b("backup");
		}
	}
	function b() {
		let { on: e } = s();
		if (e === (l !== null)) return;
		if (!e) {
			l?.abort(), l = null;
			return;
		}
		let n = new AbortController();
		l = n, t.alone(async () => {
			u = $, d({ state: "watching" }), await y(n.signal), d($);
		}, n.signal).catch((e) => {
			n.signal.aborted || console.error("[card-ingest] watching stopped:", e);
		});
	}
	let x = e.settings.onChange((e) => e === "watch" && b());
	return b(), {
		options: s,
		async choose() {
			let { token: t } = s(), n = await e.project.pickKeptDirectory("card-ingest.watch", t);
			n && (c({
				token: n.token,
				name: n.folder.name,
				on: !1
			}), t && t !== n.token && await e.project.forgetKeptDirectory(t));
		},
		setOption: (e, t) => c({ [e]: t }),
		async start() {
			let { token: r, name: i } = s(), { root: o } = a.getState();
			if (!o) return n("Open a project folder to copy the photos into.");
			let l = r ? await e.project.openKeptDirectory(r, { toRead: !0 }) : null;
			if (!l || "problem" in l) return n("{name} can't be found. Is its drive connected?", { name: i ?? "" });
			if (await Fe(e, l.folder, o)) return n("Choose a folder outside the project. Photos inside it are in the project already.");
			let u = await t.openBackup().catch(() => null);
			return Pe(u) && await Fe(e, l.folder, u) ? n("Choose a folder apart from the backup folder.") : (e.settings.set(Q, De), c({
				on: !0,
				project: v(),
				projectName: o.name
			}), null);
		},
		stop: () => c({ on: !1 }),
		dispose() {
			x(), l?.abort(), l = null, window.removeEventListener("pointerdown", g, !0), window.removeEventListener("pointerup", _, !0), window.removeEventListener("pointercancel", _, !0);
		}
	};
}
//#endregion
//#region src/session.ts
var Be = "card-ingest", Ve = {
	folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}",
	nameTemplate: "{name}",
	seqStart: 1,
	continueNumbering: !0,
	verify: !1,
	skipIngested: !0,
	offerOnInsert: !0,
	backupToken: null,
	backupName: null
}, He = "options", Ue = "sessions.folders";
function We(e) {
	let t = e.settings.get(He, {});
	return {
		...Ve,
		...typeof t == "object" && t ? t : {}
	};
}
function Ge(e, t, n, r, i) {
	let a = [t === 0 ? e("Nothing was copied.") : e("Copied {count} files.", { count: t })];
	return n > 0 && a.push(e("{count} files couldn't be copied.", { count: n })), r > 0 && a.push(e("{count} files weren't backed up.", { count: r })), i && a.push(e("Stopped before the rest.")), a.join(" ");
}
function Ke(e, t = F) {
	let n = (t, n) => e.i18n.t(t, n), r = !1, i = N({
		get: e.settings.get,
		set: (t, n) => {
			r = !0, e.settings.set(t, n), r = !1;
		}
	}), a = e.stores.create()(() => ({
		options: We(e),
		cards: [],
		source: null,
		phase: "idle",
		read: null,
		shots: null,
		unreadable: 0,
		copy: null,
		running: null,
		stopping: !1,
		status: "",
		failures: [],
		ledgerVersion: 0,
		captureFolder: e.variables.get(Ue)?.value?.capture ?? null,
		watch: Ee,
		watchStatus: $
	})), o = null, s = null, c = null, l = null, u = null, d = (t) => (u?.close(), u = e.ui.notify(t), u), f = () => a.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 })), p = (t) => {
		a.setState({ options: t }), e.settings.set(He, t);
	};
	async function m(t, r = !1) {
		o?.abort();
		let i = new AbortController();
		o = i, a.setState({
			source: t,
			phase: "reading",
			read: null,
			shots: null,
			unreadable: 0,
			...r ? {} : {
				status: "",
				failures: []
			}
		});
		try {
			let n = await z(t.folder, {
				isSupported: e.library.isSupportedName,
				dcim: !0
			});
			if (i.signal.aborted) return;
			a.setState({ read: {
				done: 0,
				total: n.length
			} });
			let r = await B(n, (t) => e.library.readMetadata(t), (e) => a.setState({ read: {
				done: e,
				total: n.length
			} }), i.signal);
			if (i.signal.aborted) return;
			a.setState({
				shots: U(r.read),
				unreadable: r.unreadable.length,
				phase: "idle",
				read: null
			});
		} catch (e) {
			if (i.signal.aborted) return;
			let r = e instanceof Error ? e.message : String(e);
			a.setState({
				phase: "idle",
				read: null,
				shots: null,
				status: n("{name} couldn't be read: {reason}", {
					name: t.name,
					reason: r
				})
			});
		} finally {
			o === i && (o = null);
		}
	}
	function h(e, t = !1) {
		if (a.getState().phase === "copying") return;
		let n = a.getState().cards.find((t) => t.id === e);
		n && m({
			kind: "card",
			id: n.id,
			name: n.name,
			folder: n.folder
		}, t);
	}
	let g = (e) => n("Card {name} is in. Its photos are ready to copy in the Card Ingest panel.", { name: e.name });
	function _() {
		let t = l;
		l = null;
		let { cards: n, options: r } = a.getState(), i = n.find((e) => e.id === t);
		i && r.offerOnInsert && (h(i.id, !0), e.ui.notify({
			message: g(i),
			tone: "info"
		}));
	}
	function v() {
		let { source: e, cards: t, phase: n } = a.getState();
		n === "copying" || e?.kind !== "card" || t.some((t) => t.id === e.id) || (o?.abort(), a.setState({
			source: null,
			shots: null,
			phase: "idle",
			read: null,
			unreadable: 0
		}));
	}
	function y(e) {
		a.setState({ cards: e });
		let { source: t, phase: n, options: r } = a.getState();
		if (c === null) {
			c = new Set(e.map((e) => e.id)), !t && e.length > 0 && h(e[0].id);
			return;
		}
		let i = e.filter((e) => !c.has(e.id));
		c = new Set(e.map((e) => e.id)), v(), l !== null && !e.some((e) => e.id === l) && (l = null);
		let o = i[i.length - 1];
		o && r.offerOnInsert && (n === "copying" ? l = o.id : (h(o.id), d({
			message: g(o),
			tone: "info"
		})));
	}
	let b = e.library.onMemoryCards(y), x = e.variables.subscribe(Ue, (e) => a.setState({ captureFolder: e.value?.capture ?? null })), S = ze(e, {
		ledger: i,
		options: () => a.getState().options,
		captureFolder: () => a.getState().captureFolder,
		copying: () => a.getState().phase === "copying",
		countShot: () => {
			let { options: e } = a.getState();
			p({
				...e,
				seqStart: e.seqStart + 1
			});
		},
		openBackup: D,
		readImported: k,
		ledgerChanged: f,
		t: n,
		alone: t
	});
	a.setState({ watch: S.options() });
	let C = e.variables.subscribe(Te, (e) => a.setState({ watchStatus: e.value })), w = e.settings.onChange((t) => {
		t === "watch" ? a.setState({ watch: S.options() }) : t === He ? a.setState({ options: We(e) }) : t === "ingested" && !r && (i.reload(), f());
	});
	function T(t = a.getState()) {
		if (!t.shots) return [];
		let { folderTemplate: n, nameTemplate: r, seqStart: o, skipIngested: s } = t.options;
		return q(t.shots, {
			folderTemplate: n,
			nameTemplate: r,
			seqStart: o,
			baseFolder: t.captureFolder ?? ""
		}, e.naming, s ? (e) => i.has(e) : () => !1);
	}
	async function E(t) {
		let n = t.files.map((e) => e.name), r = e.stores.useProjectStore.getState().root;
		if (!r || n.length === 0) return n;
		let i = r;
		try {
			for (let e of t.folder.split("/").filter(Boolean)) i = await i.getDirectoryHandle(e);
		} catch (e) {
			if (e instanceof DOMException && e.name === "NotFoundError") return n;
			throw e;
		}
		return ne(n, (t) => e.project.holds(i, t, { caseInsensitive: !0 }));
	}
	async function D() {
		let { backupToken: t, backupName: r } = a.getState().options;
		if (!t) return null;
		let i = await e.project.openKeptDirectory(t);
		return "folder" in i ? i.folder : i.problem === "unwritable" ? r ? n("{name} can't be written to.", { name: r }) : n("The backup folder can't be written to.") : r ? n("{name} can't be found. Is its drive connected?", { name: r }) : n("The backup folder can't be found. Is its drive connected?");
	}
	async function k(t) {
		let n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t);
		return n?.fileHandle ? n.fileHandle.getFile() : null;
	}
	function A(e) {
		u?.close(), u = null, a.setState({
			status: e,
			failures: []
		});
	}
	async function j() {
		let t = a.getState();
		if (t.phase !== "idle" || !t.source) return;
		if (!e.stores.useProjectStore.getState().root) return A(n("Open a project folder to copy the photos into."));
		let r = T(t).filter((e) => e.files.length > 0);
		if (r.length === 0) return A(n("Everything on this card has been copied already."));
		let o;
		try {
			let e = await D();
			if (typeof e == "string") return A(e);
			o = e;
		} catch {
			return A(n("The backup folder can't be opened just now. Try again in a moment."));
		}
		let c = new AbortController();
		s = c, a.setState({
			phase: "copying",
			copy: null,
			running: r,
			stopping: !1,
			status: "",
			failures: []
		});
		let l = d({
			message: n("Copying from {name}…", { name: t.source.name }),
			progress: 0
		});
		try {
			let s = await O(r, {
				importFiles: e.library.importFiles,
				readImported: k,
				backup: o,
				backupHolds: (t, n) => e.project.holds(t, n, { caseInsensitive: !0 }),
				verify: t.options.verify,
				remember: (e) => {
					i.add(e), f();
				},
				onProgress: (e) => {
					a.setState({ copy: e }), l?.update({ progress: e.bytesTotal > 0 ? e.bytesDone / e.bytesTotal : 1 });
				},
				signal: c.signal,
				t: n
			}), u = a.getState().options, m = J(t.options.folderTemplate) || J(t.options.nameTemplate);
			u.continueNumbering && m && s.shotsDone > 0 && p({
				...u,
				seqStart: u.seqStart + s.shotsDone
			});
			let h = Ge(n, s.copied, s.failures.length, s.notBackedUp.length, s.cancelled), g = [...s.failures, ...s.notBackedUp];
			a.setState({
				status: h,
				failures: g
			}), l = null, d({
				message: h,
				tone: g.length > 0 ? "warning" : "success"
			});
		} finally {
			l?.close(), s = null, a.setState({
				phase: "idle",
				copy: null,
				running: null,
				stopping: !1
			}), v(), _();
		}
	}
	return {
		store: a,
		watcher: S,
		plan: T,
		landingNames: E,
		chooseCard: h,
		async chooseFolder() {
			if (a.getState().phase === "copying") return;
			let t = await e.project.pickDirectory(`${Be}.source`);
			t && await m({
				kind: "folder",
				name: t.name,
				folder: t
			});
		},
		rescan() {
			let { source: e, phase: t } = a.getState();
			e && t !== "copying" && m(e);
		},
		start: j,
		cancel() {
			s && (s.abort(), a.setState({ stopping: !0 })), o && (o.abort(), a.setState({
				phase: "idle",
				read: null
			}));
		},
		setOption(e, t) {
			p({
				...a.getState().options,
				[e]: t
			});
		},
		async chooseBackup() {
			let { backupToken: t } = a.getState().options, n = await e.project.pickKeptDirectory(`${Be}.backup`, t);
			n && (p({
				...a.getState().options,
				backupToken: n.token,
				backupName: n.folder.name
			}), t && t !== n.token && await e.project.forgetKeptDirectory(t));
		},
		async clearBackup() {
			let { backupToken: t } = a.getState().options;
			p({
				...a.getState().options,
				backupToken: null,
				backupName: null
			}), t && await e.project.forgetKeptDirectory(t);
		},
		forgetIngested() {
			i.clear(), f();
		},
		ingestedCount: () => i.size(),
		dispose() {
			b(), x(), C(), w(), S.dispose(), l = null, o?.abort(), s?.abort();
		}
	};
}
//#endregion
//#region src/index.tsx
var qe = `${Be}.panel`, Je = null;
function Ye(t) {
	n(t);
	let r = Ke(t);
	Je = r, t.registerPanel({
		id: qe,
		title: "Card Ingest",
		component: () => /* @__PURE__ */ e.createElement(b, { session: r }),
		defaultDock: {
			module: "library",
			direction: "left",
			order: 5,
			width: 280,
			height: 420
		},
		modules: ["library"]
	}), t.registerSettings({
		title: "Card Ingest",
		keywords: [
			"ingest",
			"card",
			"token",
			"separator",
			"file name"
		],
		fields: d
	});
}
function Xe() {
	Je?.dispose(), Je = null;
}
//#endregion
export { qe as PANEL_ID, Ye as activate, Xe as deactivate };

//# sourceMappingURL=index.js.map