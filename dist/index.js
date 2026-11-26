//#region src/rt.ts
var e, t;
function n(n) {
	t = n, e = n.react;
}
//#endregion
//#region src/Panel.tsx
var r = "folder";
function i(e) {
	return e >= 1e9 ? `${(e / 1e9).toFixed(1)} GB` : e >= 1e6 ? `${(e / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(e / 1e3))} KB`;
}
var a = (e, t, n = `${t}s`) => `${e.toLocaleString()} ${e === 1 ? t : n}`;
function o(e) {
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
var s = "Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.";
function c({ session: n }) {
	let { Button: c, Select: l, TextInput: u, NumberInput: d, Toggle: f, Field: p, Section: m, ProgressBar: h, Row: g, Stack: _, tokens: v } = t.ui, { options: y, cards: b, source: x, phase: S, read: C, shots: w, copy: T, status: E, failures: D, unreadable: O, ledgerVersion: k } = n.store(), A = e.useMemo(() => n.plan(), [
		n,
		w,
		y,
		k
	]), { files: j, bytes: M, skipped: N } = o(A), P = A.find((e) => e.files.length > 0), F = S !== "idle", I = [...b.map((e) => ({
		value: e.id,
		label: `Card ${e.name}`
	})), ...x?.kind === "folder" ? [{
		value: r,
		label: x.name
	}] : []], L = x?.kind === "card" ? x.id : x ? r : "", R = t.naming.tokens.map((e) => ({
		title: e.group,
		items: e.tokens.map((e) => ({
			value: e.insert,
			label: `${e.label} (${e.sample})`
		}))
	})), z = {
		color: v.textMuted,
		fontSize: 11
	}, B = {
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap"
	}, V = "";
	return x ? S === "reading" ? V = C ? `Reading ${C.done.toLocaleString()} of ${C.total.toLocaleString()}…` : "Looking for photos…" : w && w.length === 0 ? V = `No photos on ${x.name}.` : w && (V = j > 0 ? `${a(j, "file")} to copy, ${i(M)}` : "Everything here has been copied already.", N > 0 && j > 0 && (V += ` · ${N.toLocaleString()} already copied`), O > 0 && (V += ` · ${a(O, "file")} couldn't be read`)) : V = b.length === 0 ? "Put a memory card in, or choose a folder." : "", /* @__PURE__ */ e.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ e.createElement(_, { gap: 12 }, /* @__PURE__ */ e.createElement(m, {
		title: "Source",
		right: /* @__PURE__ */ e.createElement(c, {
			variant: "ghost",
			size: "sm",
			disabled: !x || F,
			onClick: () => n.rescan(),
			title: "Look at the source again"
		}, "Rescan")
	}, /* @__PURE__ */ e.createElement(_, { gap: 6 }, /* @__PURE__ */ e.createElement(g, { gap: 6 }, /* @__PURE__ */ e.createElement("div", { style: {
		flex: 1,
		minWidth: 0
	} }, /* @__PURE__ */ e.createElement(l, {
		value: L,
		onChange: (e) => e !== r && n.chooseCard(e),
		options: I,
		placeholder: "No card",
		disabled: S === "copying" || I.length === 0,
		ariaLabel: "Source"
	})), /* @__PURE__ */ e.createElement(c, {
		variant: "secondary",
		size: "sm",
		disabled: S === "copying",
		onClick: () => void n.chooseFolder(),
		title: "Copy from a folder instead of a card"
	}, "Choose folder…")), S === "reading" && /* @__PURE__ */ e.createElement(h, {
		value: C && C.total > 0 ? C.done / C.total : 0,
		label: "Reading the card"
	}), V && /* @__PURE__ */ e.createElement("div", { style: z }, V))), /* @__PURE__ */ e.createElement(m, { title: "Destination" }, /* @__PURE__ */ e.createElement(_, { gap: 8 }, /* @__PURE__ */ e.createElement(p, { label: "Project folder" }, /* @__PURE__ */ e.createElement(u, {
		value: y.folderTemplate,
		onChange: (e) => n.setOption("folderTemplate", e),
		disabled: S === "copying",
		"aria-label": "Project folder",
		title: `The folder in the project each photo goes to, "/" between folders. Empty for the project's own folder. ${s}`
	})), /* @__PURE__ */ e.createElement(p, { label: "File name" }, /* @__PURE__ */ e.createElement(_, { gap: 4 }, /* @__PURE__ */ e.createElement(u, {
		value: y.nameTemplate,
		onChange: (e) => n.setOption("nameTemplate", e),
		disabled: S === "copying",
		"aria-label": "File name",
		title: `Each photo's new name, without its extension. {name} keeps the card's name. A RAW and its JPEG get one name. ${s}`
	}), /* @__PURE__ */ e.createElement(l, {
		value: "",
		onChange: (e) => n.setOption("nameTemplate", `${y.nameTemplate}${e}`),
		groups: R,
		placeholder: "Add a token…",
		disabled: S === "copying",
		ariaLabel: "Add a token to the file name"
	}))), /* @__PURE__ */ e.createElement(p, { label: "Start number" }, /* @__PURE__ */ e.createElement(g, {
		gap: 12,
		align: "center"
	}, /* @__PURE__ */ e.createElement(d, {
		value: y.seqStart,
		onChange: (e) => n.setOption("seqStart", Math.max(0, Math.round(e))),
		min: 0,
		disabled: S === "copying",
		"aria-label": "Start number",
		title: "What {seq} counts from"
	}), /* @__PURE__ */ e.createElement("span", { title: "After an ingest, the start number moves on past the numbers it used" }, /* @__PURE__ */ e.createElement(f, {
		checked: y.continueNumbering,
		onChange: (e) => n.setOption("continueNumbering", e),
		label: "Continue",
		ariaLabel: "Continue numbering"
	})))), P && /* @__PURE__ */ e.createElement("div", {
		style: z,
		title: `Where the first photo will go: ${[P.folder, P.files[0].name].filter(Boolean).join("/")}`
	}, P.folder && /* @__PURE__ */ e.createElement("div", { style: B }, P.folder, "/"), /* @__PURE__ */ e.createElement("div", { style: B }, P.files[0].name)))), /* @__PURE__ */ e.createElement(m, { title: "Backup" }, /* @__PURE__ */ e.createElement(g, { gap: 6 }, /* @__PURE__ */ e.createElement("div", {
		style: {
			...B,
			flex: 1,
			minWidth: 0,
			fontSize: 12,
			color: v.textPrimary
		},
		title: y.backupName ?? void 0
	}, y.backupName ?? /* @__PURE__ */ e.createElement("span", { style: z }, "None")), /* @__PURE__ */ e.createElement(c, {
		variant: "secondary",
		size: "sm",
		disabled: S === "copying",
		onClick: () => void n.chooseBackup(),
		title: "A second folder, on another drive, that gets a copy of every file as it is copied"
	}, y.backupName ? "Change…" : "Choose…"), y.backupName && /* @__PURE__ */ e.createElement(c, {
		variant: "ghost",
		size: "sm",
		disabled: S === "copying",
		onClick: () => void n.clearBackup()
	}, "Remove"))), /* @__PURE__ */ e.createElement(m, { title: "Options" }, /* @__PURE__ */ e.createElement(_, { gap: 6 }, /* @__PURE__ */ e.createElement("span", { title: "Read every copy back and compare it with the card. Slower." }, /* @__PURE__ */ e.createElement(f, {
		checked: y.verify,
		onChange: (e) => n.setOption("verify", e),
		label: "Verify copies"
	})), /* @__PURE__ */ e.createElement("span", { title: "Files copied off a card before are left out, so putting a card in again copies only what is new" }, /* @__PURE__ */ e.createElement(f, {
		checked: y.skipIngested,
		onChange: (e) => n.setOption("skipIngested", e),
		label: "Skip files already copied"
	})), /* @__PURE__ */ e.createElement("span", { title: "When a card is put in, make it the source and say so" }, /* @__PURE__ */ e.createElement(f, {
		checked: y.offerOnInsert,
		onChange: (e) => n.setOption("offerOnInsert", e),
		label: "Offer when a card is put in"
	})), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(c, {
		variant: "ghost",
		size: "sm",
		disabled: F || n.ingestedCount() === 0,
		onClick: () => n.forgetIngested(),
		title: "Forget which files were copied before, so they can be copied again"
	}, "Forget copied files")))), /* @__PURE__ */ e.createElement(_, { gap: 6 }, S === "copying" ? /* @__PURE__ */ e.createElement(c, {
		variant: "secondary",
		full: !0,
		onClick: () => n.cancel(),
		title: "Stop after the photo being copied"
	}, "Stop") : /* @__PURE__ */ e.createElement(c, {
		variant: "primary",
		full: !0,
		disabled: F || j === 0,
		onClick: () => void n.start()
	}, j > 0 ? `Copy ${a(j, "file")}` : "Copy"), T && /* @__PURE__ */ e.createElement(h, {
		value: T.bytesTotal > 0 ? T.bytesDone / T.bytesTotal : 0,
		label: "Copying"
	}), T && /* @__PURE__ */ e.createElement("div", { style: z }, T.filesDone.toLocaleString(), " of ", a(T.filesTotal, "file"), ", ", i(T.bytesDone), " of ", i(T.bytesTotal)), E && /* @__PURE__ */ e.createElement("div", { style: { fontSize: 11 } }, E), D.length > 0 && /* @__PURE__ */ e.createElement("ul", { style: {
		margin: 0,
		paddingLeft: 16,
		fontSize: 11,
		color: v.textSecondary
	} }, D.slice(0, 20).map((t, n) => /* @__PURE__ */ e.createElement("li", { key: `${t.name}-${n}` }, t.name, ": ", t.reason)), D.length > 20 && /* @__PURE__ */ e.createElement("li", null, "and ", (D.length - 20).toLocaleString(), " more")))));
}
//#endregion
//#region src/copy.ts
var l = (e) => e instanceof Error ? e.message : String(e);
async function u(e, t) {
	if (!t || e.size !== t.size) return !1;
	let [n, r] = await Promise.all([e.arrayBuffer(), t.arrayBuffer()]), i = new Uint8Array(n), a = new Uint8Array(r);
	for (let e = 0; e < i.length; e++) if (i[e] !== a[e]) return !1;
	return !0;
}
async function d(e, t) {
	let n = t.toLowerCase();
	for await (let t of e.keys()) if (t.toLowerCase() === n) return !0;
	return !1;
}
async function f(e, t) {
	let n = e;
	for (let e of t.split("/").filter(Boolean)) n = await n.getDirectoryHandle(e, { create: !0 });
	return n;
}
async function p(e, t, n, r, i) {
	try {
		let a = await f(e, t);
		if (await d(a, n)) return `“${n}” is already in the backup folder, so it wasn't backed up.`;
		let o = await a.getFileHandle(n, { create: !0 }), s = await o.createWritable();
		return await s.write(r), await s.close(), i && !await u(r, await o.getFile()) ? "The backup copy didn't match the card." : null;
	} catch (e) {
		return `Couldn't back it up: ${l(e)}`;
	}
}
async function m(e, t) {
	let n = e.filter((e) => e.files.length > 0), r = {
		filesDone: 0,
		filesTotal: n.reduce((e, t) => e + t.files.length, 0),
		bytesDone: 0,
		bytesTotal: n.reduce((e, t) => e + t.files.reduce((e, t) => e + t.file.meta.size, 0), 0)
	}, i = {
		copied: 0,
		shotsDone: 0,
		shotsCopied: 0,
		failures: [],
		cancelled: !1
	}, a = (e, t) => i.failures.push({
		name: e,
		reason: t
	});
	for (let e of n) {
		if (t.signal?.aborted) {
			i.cancelled = !0;
			break;
		}
		let n = [];
		for (let { file: t, key: r, name: i } of e.files) try {
			n.push({
				name: i,
				key: r,
				source: t.name,
				data: await t.handle.getFile()
			});
		} catch (e) {
			a(t.name, `Couldn't read it from the card: ${l(e)}`);
		}
		let o = n.length > 0 ? await t.importFiles(n.map(({ name: e, data: t }) => ({
			name: e,
			data: t
		})), {
			folder: e.folder || void 0,
			unique: !0
		}) : [], s = [];
		for (let [r, i] of o.entries()) {
			let { source: o, key: c, data: l } = n[r];
			if ("error" in i) {
				a(o, i.error);
				continue;
			}
			let d = i.savedAs ?? i.name;
			if (t.verify && !await u(l, await t.readImported(i.id).catch(() => null))) {
				a(o, "The copy in the project didn't match the card.");
				continue;
			}
			let f = t.backup ? await p(t.backup, e.folder, d, l, t.verify) : null;
			f ? a(o, f) : s.push(c);
		}
		s.length > 0 && (t.remember(s), i.shotsCopied++), i.copied += o.filter((e) => "id" in e).length, i.shotsDone++, r.filesDone += e.files.length, r.bytesDone += e.files.reduce((e, t) => e + t.file.meta.size, 0), t.onProgress?.({ ...r });
	}
	return t.signal?.aborted && (i.cancelled = !0), i;
}
//#endregion
//#region src/ledger.ts
var h = "ingested", g = 5e4;
function _(e) {
	let t = 3735928559, n = 1103547991;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 2654435761), n = Math.imul(n ^ i, 1597334677);
	}
	return t = Math.imul(t ^ t >>> 16, 2246822507) ^ Math.imul(n ^ n >>> 13, 3266489909), n = Math.imul(n ^ n >>> 16, 2246822507) ^ Math.imul(t ^ t >>> 13, 3266489909), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function v(e) {
	let { exif: t } = e, n = t.dateTimeOriginal ? `${t.dateTimeOriginal}.${t.subSecTimeOriginal ?? ""}` : `m${e.modified ?? ""}`;
	return _([
		e.name.toLowerCase(),
		e.size,
		n,
		t.bodySerial ?? "",
		t.cameraModel ?? ""
	].join("\0"));
}
function y(e) {
	let t = e.get(h, []), n = new Set(Array.isArray(t) ? t.filter((e) => typeof e == "string") : []), r = () => e.set(h, [...n]);
	return {
		has: (e) => n.has(e),
		add(e) {
			let t = !1;
			for (let r of e) n.has(r) || (n.add(r), t = !0);
			if (!t) return;
			let i = n.size - g;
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
		size: () => n.size
	};
}
//#endregion
//#region src/plan.ts
function b(e) {
	let t = e.lastIndexOf(".");
	return t > 0 ? {
		base: e.slice(0, t),
		ext: e.slice(t)
	} : {
		base: e,
		ext: ""
	};
}
var x = (e, t) => e < t ? -1 : +(e > t);
async function* S(e) {
	yield* e.values();
}
async function C(e) {
	for await (let t of S(e)) if (t.kind === "directory" && t.name.toUpperCase() === "DCIM") return t;
	return null;
}
async function w(e, t) {
	let n = t.dcim ? await C(e) : null, r = [], i = async (e, n) => {
		for await (let a of S(e)) a.name.startsWith(".") || (a.kind === "directory" ? await i(a, n ? `${n}/${a.name}` : a.name) : t.isSupported(a.name) && r.push({
			handle: a,
			dir: n,
			name: a.name
		}));
	};
	return await i(n ?? e, n ? n.name : ""), r.sort((e, t) => x(e.dir, t.dir) || x(e.name, t.name));
}
async function T(e, t, n, r) {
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
function E(e, t) {
	if (t === void 0) return [Infinity, 0];
	let n = (e.subSecTimeOriginal ?? "").replace(/\D/g, "");
	return [Math.floor(t / 1e3), n ? Number(`0.${n}`) : 0];
}
function D(e) {
	return [...e].sort((e, t) => Number(!e.meta.exif.dateTimeOriginal) - Number(!t.meta.exif.dateTimeOriginal) || t.meta.size - e.meta.size)[0];
}
function O(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = `${n.dir}\0${b(n.name).base.toLowerCase()}`, r = t.get(e);
		r ? r.push(n) : t.set(e, [n]);
	}
	return [...t.values()].map((e) => {
		let t = [...e].sort((e, t) => x(e.name, t.name)), n = D(t);
		return {
			dir: n.dir,
			base: b(n.name).base,
			files: t,
			lead: n
		};
	}).sort((e, t) => {
		let [n, r] = E(e.lead.meta.exif, e.lead.meta.dateCreated), [i, a] = E(t.lead.meta.exif, t.lead.meta.dateCreated);
		return n - i || r - a || x(e.dir, t.dir) || x(e.base, t.base);
	});
}
function k(e) {
	let { lead: t } = e;
	return {
		filename: t.name,
		exif: t.meta.exif,
		dateCreated: t.meta.dateCreated,
		folderName: e.dir.split("/").pop() ?? ""
	};
}
function A(e, t, n, r) {
	let i = 0;
	return e.map((e) => {
		let a = e.files.map((e) => ({
			file: e,
			key: v({
				name: e.name,
				size: e.meta.size,
				exif: e.meta.exif,
				modified: e.meta.dateCreated
			})
		})).filter(({ key: e }) => !r(e)), o = k(e), s = {
			index: i,
			seqStart: t.seqStart
		}, c = n.render(t.nameTemplate, o, s) || e.base, l = n.renderFolder(t.folderTemplate, o, s);
		return a.length > 0 && i++, {
			shot: e,
			folder: l,
			files: a.map(({ file: e, key: t }) => ({
				file: e,
				key: t,
				name: `${c}${b(e.name).ext}`
			})),
			skipped: e.files.length - a.length
		};
	});
}
//#endregion
//#region src/session.ts
var j = "card-ingest", M = {
	folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}",
	nameTemplate: "{name}",
	seqStart: 1,
	continueNumbering: !0,
	verify: !1,
	skipIngested: !0,
	offerOnInsert: !0,
	backupToken: null,
	backupName: null
}, N = "options", P = (e, t, n = `${t}s`) => `${e.toLocaleString()} ${e === 1 ? t : n}`;
function F(e) {
	let t = e.settings.get(N, {});
	return {
		...M,
		...typeof t == "object" && t ? t : {}
	};
}
function I(e, t, n) {
	let r = [e === 0 ? "Nothing was copied." : `Copied ${P(e, "file")}.`];
	return t > 0 && r.push(`${P(t, "file")} couldn't be copied.`), n && r.push("Stopped before the rest."), r.join(" ");
}
function L(e) {
	let t = y(e.settings), n = e.stores.create()(() => ({
		options: F(e),
		cards: [],
		source: null,
		phase: "idle",
		read: null,
		shots: null,
		unreadable: 0,
		copy: null,
		status: "",
		failures: [],
		ledgerVersion: 0
	})), r = null, i = null, a = null, o = (t) => {
		n.setState({ options: t }), e.settings.set(N, t);
	};
	async function s(t) {
		r?.abort();
		let i = new AbortController();
		r = i, n.setState({
			source: t,
			phase: "reading",
			read: null,
			shots: null,
			unreadable: 0,
			status: "",
			failures: []
		});
		try {
			let r = await w(t.folder, {
				isSupported: e.library.isSupportedName,
				dcim: !0
			});
			if (i.signal.aborted) return;
			n.setState({ read: {
				done: 0,
				total: r.length
			} });
			let a = await T(r, (t) => e.library.readMetadata(t), (e) => n.setState({ read: {
				done: e,
				total: r.length
			} }), i.signal);
			if (i.signal.aborted) return;
			n.setState({
				shots: O(a.read),
				unreadable: a.unreadable.length,
				phase: "idle",
				read: null
			});
		} catch (e) {
			if (i.signal.aborted) return;
			let r = e instanceof Error ? e.message : String(e);
			n.setState({
				phase: "idle",
				read: null,
				shots: null,
				status: `Couldn't read ${t.name}: ${r}`
			});
		} finally {
			r === i && (r = null);
		}
	}
	function c(e) {
		if (n.getState().phase === "copying") return;
		let t = n.getState().cards.find((t) => t.id === e);
		t && s({
			kind: "card",
			id: t.id,
			name: t.name,
			folder: t.folder
		});
	}
	function l(t) {
		n.setState({ cards: t });
		let { source: i, phase: o, options: s } = n.getState();
		if (a === null) {
			a = new Set(t.map((e) => e.id)), !i && t.length > 0 && c(t[0].id);
			return;
		}
		let l = t.filter((e) => !a.has(e.id));
		a = new Set(t.map((e) => e.id)), i?.kind === "card" && !t.some((e) => e.id === i.id) && o !== "copying" && (r?.abort(), n.setState({
			source: null,
			shots: null,
			phase: "idle",
			read: null,
			unreadable: 0
		}));
		let u = l[l.length - 1];
		u && s.offerOnInsert && o !== "copying" && (c(u.id), e.ui.notify({
			message: `Card ${u.name} is in. Its photos are ready to copy in the Ingest panel.`,
			tone: "info"
		}));
	}
	let u = e.library.onMemoryCards(l);
	function d(r = n.getState()) {
		if (!r.shots) return [];
		let { folderTemplate: i, nameTemplate: a, seqStart: o, skipIngested: s } = r.options;
		return A(r.shots, {
			folderTemplate: i,
			nameTemplate: a,
			seqStart: o
		}, e.naming, s ? (e) => t.has(e) : () => !1);
	}
	async function f() {
		let { backupToken: t, backupName: r } = n.getState().options;
		if (!t) return null;
		let i = await e.project.openKeptDirectory(t);
		if ("folder" in i) return i.folder;
		let a = r ?? "The backup folder";
		return i.problem === "unwritable" ? `${a} can't be written to.` : `${a} can't be found. Is its drive connected?`;
	}
	async function p(t) {
		let n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t);
		return n?.fileHandle ? n.fileHandle.getFile() : null;
	}
	async function h() {
		let r = n.getState();
		if (r.phase !== "idle" || !r.source) return;
		if (!e.stores.useProjectStore.getState().root) {
			n.setState({ status: "Open a project folder to copy the photos into." });
			return;
		}
		let a = d(r).filter((e) => e.files.length > 0);
		if (a.length === 0) {
			n.setState({ status: "Everything on this card has been copied already." });
			return;
		}
		let s;
		try {
			let e = await f();
			if (typeof e == "string") {
				n.setState({ status: e });
				return;
			}
			s = e;
		} catch {
			n.setState({ status: "The backup folder can't be opened just now. Try again in a moment." });
			return;
		}
		let c = new AbortController();
		i = c, n.setState({
			phase: "copying",
			copy: null,
			status: "",
			failures: []
		});
		let l = e.ui.notify({
			message: `Copying from ${r.source.name}…`,
			progress: 0
		});
		try {
			let i = await m(a, {
				importFiles: e.library.importFiles,
				readImported: p,
				backup: s,
				verify: r.options.verify,
				remember: (e) => {
					t.add(e), n.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 }));
				},
				onProgress: (e) => {
					n.setState({ copy: e }), l?.update({ progress: e.bytesTotal > 0 ? e.bytesDone / e.bytesTotal : 1 });
				},
				signal: c.signal
			}), u = n.getState().options;
			u.continueNumbering && i.shotsDone > 0 && o({
				...u,
				seqStart: u.seqStart + i.shotsDone
			});
			let d = I(i.copied, i.failures.length, i.cancelled);
			n.setState({
				status: d,
				failures: i.failures
			}), l.close(), l = null, e.ui.notify({
				message: d,
				tone: i.failures.length > 0 ? "warning" : "success"
			});
		} finally {
			l?.close(), i = null, n.setState({
				phase: "idle",
				copy: null
			});
		}
	}
	return {
		store: n,
		plan: d,
		chooseCard: c,
		async chooseFolder() {
			if (n.getState().phase === "copying") return;
			let t = await e.project.pickDirectory(`${j}.source`);
			t && await s({
				kind: "folder",
				name: t.name,
				folder: t
			});
		},
		rescan() {
			let { source: e, phase: t } = n.getState();
			e && t !== "copying" && s(e);
		},
		start: h,
		cancel() {
			i?.abort(), r && (r.abort(), n.setState({
				phase: "idle",
				read: null
			}));
		},
		setOption(e, t) {
			o({
				...n.getState().options,
				[e]: t
			});
		},
		async chooseBackup() {
			let { backupToken: t } = n.getState().options, r = await e.project.pickKeptDirectory(`${j}.backup`, t);
			r && (o({
				...n.getState().options,
				backupToken: r.token,
				backupName: r.folder.name
			}), t && t !== r.token && await e.project.forgetKeptDirectory(t));
		},
		async clearBackup() {
			let { backupToken: t } = n.getState().options;
			o({
				...n.getState().options,
				backupToken: null,
				backupName: null
			}), t && await e.project.forgetKeptDirectory(t);
		},
		forgetIngested() {
			t.clear(), n.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 }));
		},
		ingestedCount: () => t.size(),
		dispose() {
			u(), r?.abort(), i?.abort();
		}
	};
}
//#endregion
//#region src/index.tsx
var R = `${j}.panel`, z = null;
function B(t) {
	n(t);
	let r = L(t);
	z = r, t.registerPanel({
		id: R,
		title: "Ingest",
		component: () => /* @__PURE__ */ e.createElement(c, { session: r }),
		defaultDock: {
			module: "library",
			direction: "left",
			order: 5,
			width: 280,
			height: 420
		},
		modules: ["library"]
	});
}
function V() {
	z?.dispose(), z = null;
}
//#endregion
export { R as PANEL_ID, B as activate, V as deactivate };

//# sourceMappingURL=index.js.map