//#region src/rt.ts
var e, t;
function n(n) {
	t = n, e = n.react;
}
//#endregion
//#region src/settings.ts
var r = "tokenSeparator", i = {
	_: "_",
	"-": "-",
	space: " ",
	none: ""
}, a = [{
	key: r,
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
function o(e) {
	return i[e.get("tokenSeparator", "_")] ?? "_";
}
//#endregion
//#region src/Panel.tsx
var s = "folder";
function c(e) {
	return e === 0 ? "0 KB" : e >= 1e9 ? `${(e / 1e9).toFixed(1)} GB` : e >= 1e6 ? `${(e / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(e / 1e3))} KB`;
}
var l = (e, t, n = `${t}s`) => `${e.toLocaleString()} ${e === 1 ? t : n}`;
function u(e) {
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
var d = /[-_ .]/;
function f(e, t, n, r, i) {
	let a = e.slice(0, n), o = e.slice(r), s = a && !d.test(a.slice(-1)) ? i : "", c = o && !d.test(o[0]) ? i : "", l = `${a}${s}${t}`;
	return {
		value: `${l}${c}${o}`,
		caret: l.length
	};
}
var p = "Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.", m = 3e3;
function h(n, r, i) {
	let a = t.stores.useCatalogStore((e) => e.photos.length), o = r ? [r.folder, ...r.files.map((e) => e.name)].join(" ") : "", [s, c] = e.useState(null);
	return e.useEffect(() => {
		if (!r || i) return;
		let e = !0, t = () => n.landingNames(r).then((t) => e && c((e) => e?.key === o && e.name === t[0] ? e : {
			key: o,
			name: t[0]
		}), () => e && c(null));
		t();
		let a = setInterval(() => document.hidden || void t(), m);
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
function g({ session: n }) {
	let { Button: r, Select: i, TextInput: a, NumberInput: d, Toggle: m, Field: g, Section: _, ProgressBar: v, Row: y, Stack: b, Text: x } = t.ui, { options: S, cards: C, source: w, phase: T, read: E, shots: D, copy: O, running: k, stopping: A, status: j, failures: M, unreadable: N, ledgerVersion: P, captureFolder: F } = n.store(), I = e.useMemo(() => n.plan(), [
		n,
		D,
		S,
		P,
		F
	]), L = k ?? I, R = e.useRef(null), z = T === "copying", { files: B, bytes: V, skipped: H } = u(L), U = L.find((e) => e.files.length > 0), W = T !== "idle", G = h(n, U, z), K = [...C.map((e) => ({
		value: e.id,
		label: `Card ${e.name}`
	})), ...w?.kind === "folder" ? [{
		value: s,
		label: w.name
	}] : []], q = w?.kind === "card" ? w.id : w ? s : "", J = t.naming.tokens.map((e) => ({
		title: e.group,
		items: e.tokens.map((e) => ({
			value: e.insert,
			label: `${e.label} · ${e.sample}`
		}))
	})), Y = (e) => {
		let r = S.nameTemplate, i = R.current, a = Math.min(i?.start ?? r.length, r.length), s = f(r, e, a, Math.min(Math.max(i?.end ?? a, a), r.length), o(t.settings));
		R.current = {
			start: s.caret,
			end: s.caret
		}, n.setOption("nameTemplate", s.value);
	}, X = "";
	return w ? T === "reading" ? X = E ? `Reading ${E.done.toLocaleString()} of ${E.total.toLocaleString()}…` : "Looking for photos…" : D && D.length === 0 ? X = `${w.name} has no photos.` : D && (X = B > 0 ? `${l(B, "file")} to copy, ${c(V)}` : "Everything here has been copied already.", H > 0 && B > 0 && (X += ` · ${H.toLocaleString()} already copied`), N > 0 && (X += ` · ${l(N, "file")} couldn't be read`)) : X = C.length === 0 ? "Put a memory card in, or choose a folder." : "Pick a card to copy from, or choose a folder.", /* @__PURE__ */ e.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ e.createElement(b, { gap: 12 }, /* @__PURE__ */ e.createElement(_, {
		title: "Source",
		right: /* @__PURE__ */ e.createElement(r, {
			variant: "ghost",
			size: "sm",
			disabled: !w || W,
			onClick: () => n.rescan(),
			title: "Look at the source again"
		}, "Rescan")
	}, /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(y, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 120px",
		minWidth: 0
	} }, /* @__PURE__ */ e.createElement(i, {
		value: q,
		onChange: (e) => e !== s && n.chooseCard(e),
		options: K,
		placeholder: C.length > 0 ? "Pick a card" : "No card",
		disabled: z || K.length === 0,
		ariaLabel: "Source"
	})), /* @__PURE__ */ e.createElement(r, {
		variant: "secondary",
		size: "sm",
		disabled: z,
		onClick: () => void n.chooseFolder(),
		title: "Copy from a folder instead of a card"
	}, "Choose folder…")), T === "reading" && /* @__PURE__ */ e.createElement(v, {
		value: E && E.total > 0 ? E.done / E.total : 0,
		label: "Reading the card"
	}), X && /* @__PURE__ */ e.createElement(x, { tone: "muted" }, X))), /* @__PURE__ */ e.createElement(_, { title: "Destination" }, /* @__PURE__ */ e.createElement(b, { gap: 8 }, /* @__PURE__ */ e.createElement(g, { label: "Project folder" }, /* @__PURE__ */ e.createElement(a, {
		value: S.folderTemplate,
		onChange: (e) => n.setOption("folderTemplate", e),
		disabled: z,
		"aria-label": "Project folder",
		title: `The folder in the project each photo goes to, "/" between folders. Empty for the project's own folder. ${p}`
	})), /* @__PURE__ */ e.createElement(g, { label: "File name" }, /* @__PURE__ */ e.createElement(b, { gap: 4 }, /* @__PURE__ */ e.createElement(a, {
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
		"aria-label": "File name",
		title: `Each photo's new name, without its extension. {name} keeps the card's name as it is. A RAW and its JPEG get one name. ${p}`
	}), /* @__PURE__ */ e.createElement(i, {
		value: "",
		onChange: Y,
		groups: J,
		placeholder: "Add a token…",
		disabled: z,
		ariaLabel: "Add a token to the file name"
	}))), /* @__PURE__ */ e.createElement(g, { label: "Start number" }, /* @__PURE__ */ e.createElement(y, {
		gap: 12,
		align: "center"
	}, /* @__PURE__ */ e.createElement(d, {
		value: S.seqStart,
		onChange: (e) => n.setOption("seqStart", Math.max(0, Math.round(e))),
		min: 0,
		disabled: z,
		"aria-label": "Start number",
		title: "What {seq} and {letter} count from (1 is a)"
	}), /* @__PURE__ */ e.createElement(m, {
		checked: S.continueNumbering,
		onChange: (e) => n.setOption("continueNumbering", e),
		label: "Continue",
		ariaLabel: "Continue numbering",
		disabled: z,
		title: "After an ingest, the start number moves on past the numbers it used"
	}))), U && G && /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		title: `Where the first photo will go: ${[U.folder, G].filter(Boolean).join("/")}`
	}, U.folder && /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		truncate: !0
	}, U.folder, "/"), /* @__PURE__ */ e.createElement(x, {
		tone: "muted",
		truncate: !0
	}, G)))), /* @__PURE__ */ e.createElement(_, { title: "Backup" }, /* @__PURE__ */ e.createElement(y, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 80px",
		minWidth: 0
	} }, S.backupName ? /* @__PURE__ */ e.createElement(x, {
		truncate: !0,
		title: S.backupName
	}, S.backupName) : /* @__PURE__ */ e.createElement(x, { tone: "muted" }, "None")), /* @__PURE__ */ e.createElement(y, { gap: 6 }, /* @__PURE__ */ e.createElement(r, {
		variant: "secondary",
		size: "sm",
		disabled: z,
		onClick: () => void n.chooseBackup(),
		title: "A second folder, on another drive, that gets a copy of every file as it is copied"
	}, S.backupName ? "Change…" : "Choose…"), S.backupName && /* @__PURE__ */ e.createElement(r, {
		variant: "ghost",
		size: "sm",
		disabled: z,
		onClick: () => void n.clearBackup()
	}, "Remove")))), /* @__PURE__ */ e.createElement(_, { title: "Options" }, /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(m, {
		checked: S.verify,
		onChange: (e) => n.setOption("verify", e),
		label: "Verify copies",
		disabled: z,
		title: "Read every copy back and compare it with the card. Slower."
	}), /* @__PURE__ */ e.createElement(m, {
		checked: S.skipIngested,
		onChange: (e) => n.setOption("skipIngested", e),
		label: "Skip files already copied",
		disabled: z,
		title: "Files copied off a card before are left out, so putting a card in again copies only what is new"
	}), /* @__PURE__ */ e.createElement(m, {
		checked: S.offerOnInsert,
		onChange: (e) => n.setOption("offerOnInsert", e),
		label: "Offer new cards",
		disabled: z,
		title: "When a card is put in, make it the source and say so"
	}), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(r, {
		variant: "secondary",
		size: "sm",
		disabled: W || n.ingestedCount() === 0,
		onClick: () => n.forgetIngested(),
		title: "Forget which files were copied before, so they can be copied again"
	}, "Forget copied files")))), /* @__PURE__ */ e.createElement(b, { gap: 6 }, /* @__PURE__ */ e.createElement(r, {
		variant: "primary",
		full: !0,
		disabled: W || B === 0,
		onClick: () => void n.start()
	}, B > 0 ? `Copy ${l(B, "file")}` : "Copy"), z && /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(r, {
		variant: "secondary",
		size: "sm",
		disabled: A,
		onClick: () => n.cancel(),
		title: "Stop after the photo being copied"
	}, "Stop")), O && /* @__PURE__ */ e.createElement(v, {
		value: O.bytesTotal > 0 ? O.bytesDone / O.bytesTotal : 0,
		label: "Copying"
	}), O && /* @__PURE__ */ e.createElement(x, { tone: "muted" }, O.filesDone.toLocaleString(), " of ", l(O.filesTotal, "file"), ", ", c(O.bytesDone), " of ", c(O.bytesTotal)), j && /* @__PURE__ */ e.createElement(x, null, j), M.length > 0 && /* @__PURE__ */ e.createElement(b, { gap: 6 }, M.slice(0, 20).map((t, n) => /* @__PURE__ */ e.createElement(x, {
		key: `${t.name}-${n}`,
		tone: "secondary"
	}, t.name, ": ", t.reason)), M.length > 20 && /* @__PURE__ */ e.createElement(x, { tone: "secondary" }, "and ", (M.length - 20).toLocaleString(), " more")))));
}
//#endregion
//#region src/copy.ts
var _ = (e) => e instanceof Error ? e.message : String(e);
async function v(e, t) {
	if (!t || e.size !== t.size) return !1;
	let [n, r] = await Promise.all([e.arrayBuffer(), t.arrayBuffer()]), i = new Uint8Array(n), a = new Uint8Array(r);
	for (let e = 0; e < i.length; e++) if (i[e] !== a[e]) return !1;
	return !0;
}
async function y(e, t) {
	let n = e;
	for (let e of t.split("/").filter(Boolean)) n = await n.getDirectoryHandle(e, { create: !0 });
	return n;
}
async function b(e, t, n, r, i, a, o) {
	try {
		let s = await y(e, t);
		if (await o(s, n)) return `${n === r ? "A file of that name" : `“${n}”`} is already in the backup folder, so it wasn't backed up.`;
		let c = await s.getFileHandle(n, { create: !0 }), l = await c.createWritable();
		return await l.write(i), await l.close(), a && !await v(i, await c.getFile()) ? "The backup copy didn't match the card." : null;
	} catch (e) {
		return `Couldn't back it up: ${_(e)}`;
	}
}
async function x(e, t) {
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
		notBackedUp: [],
		cancelled: !1
	}, a = (e, t) => i.failures.push({
		name: e,
		reason: t
	});
	t.onProgress?.({ ...r });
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
			a(t.name, `Couldn't read it from the card: ${_(e)}`);
		}
		let o = n.length > 0 ? await t.importFiles(n.map(({ name: e, data: t }) => ({
			name: e,
			data: t
		})), {
			folder: e.folder || void 0,
			unique: !0
		}) : [], s = [];
		for (let [r, c] of o.entries()) {
			let { source: o, key: l, data: u } = n[r];
			if ("error" in c) {
				a(o, c.error);
				continue;
			}
			let d = c.savedAs ?? c.name;
			if (t.verify && !await v(u, await t.readImported(c.id).catch(() => null))) {
				a(o, "The copy in the project didn't match the card.");
				continue;
			}
			s.push(l);
			let f = t.backup ? await b(t.backup, e.folder, d, o, u, t.verify, t.backupHolds) : null;
			f && i.notBackedUp.push({
				name: o,
				reason: f
			});
		}
		s.length > 0 && (t.remember(s), i.shotsCopied++), i.copied += s.length, i.shotsDone++, r.filesDone += e.files.length, r.bytesDone += e.files.reduce((e, t) => e + t.file.meta.size, 0), t.onProgress?.({ ...r });
	}
	return t.signal?.aborted && (i.cancelled = !0), i;
}
//#endregion
//#region src/ledger.ts
var S = "ingested", C = 5e4;
function w(e) {
	let t = 3735928559, n = 1103547991;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 2654435761), n = Math.imul(n ^ i, 1597334677);
	}
	return t = Math.imul(t ^ t >>> 16, 2246822507) ^ Math.imul(n ^ n >>> 13, 3266489909), n = Math.imul(n ^ n >>> 16, 2246822507) ^ Math.imul(t ^ t >>> 13, 3266489909), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function T(e) {
	let { exif: t } = e, n = t.dateTimeOriginal ? `${t.dateTimeOriginal}.${t.subSecTimeOriginal ?? ""}` : `m${e.modified ?? ""}`;
	return w([
		e.name.toLowerCase(),
		e.size,
		n,
		t.bodySerial ?? "",
		t.cameraModel ?? ""
	].join("\0"));
}
function E(e) {
	let t = e.get(S, []), n = new Set(Array.isArray(t) ? t.filter((e) => typeof e == "string") : []), r = () => e.set(S, [...n]);
	return {
		has: (e) => n.has(e),
		add(e) {
			let t = !1;
			for (let r of e) n.has(r) || (n.add(r), t = !0);
			if (!t) return;
			let i = n.size - C;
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
function D(e) {
	let t = e.lastIndexOf(".");
	return t > 0 ? {
		base: e.slice(0, t),
		ext: e.slice(t)
	} : {
		base: e,
		ext: ""
	};
}
var O = (e, t) => e < t ? -1 : +(e > t);
async function k(e) {
	for await (let t of e.values()) if (t.kind === "directory" && t.name.toUpperCase() === "DCIM") return t;
	return null;
}
async function A(e, t) {
	let n = t.dcim ? await k(e) : null, r = [], i = async (e, n) => {
		for await (let a of e.values()) a.name.startsWith(".") || (a.kind === "directory" ? await i(a, n ? `${n}/${a.name}` : a.name) : t.isSupported(a.name) && r.push({
			handle: a,
			dir: n,
			name: a.name
		}));
	};
	return await i(n ?? e, n ? n.name : ""), r.sort((e, t) => O(e.dir, t.dir) || O(e.name, t.name));
}
async function j(e, t, n, r) {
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
function M(e, t) {
	if (t === void 0) return [Infinity, 0];
	let n = (e.subSecTimeOriginal ?? "").replace(/\D/g, "");
	return [Math.floor(t / 1e3), n ? Number(`0.${n}`) : 0];
}
function N(e) {
	return [...e].sort((e, t) => Number(!e.meta.exif.dateTimeOriginal) - Number(!t.meta.exif.dateTimeOriginal) || t.meta.size - e.meta.size)[0];
}
function P(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = `${n.dir}\0${D(n.name).base.toLowerCase()}`, r = t.get(e);
		r ? r.push(n) : t.set(e, [n]);
	}
	return [...t.values()].map((e) => {
		let t = [...e].sort((e, t) => O(e.name, t.name)), n = N(t);
		return {
			dir: n.dir,
			base: D(n.name).base,
			files: t,
			lead: n
		};
	}).sort((e, t) => {
		let [n, r] = M(e.lead.meta.exif, e.lead.meta.dateCreated), [i, a] = M(t.lead.meta.exif, t.lead.meta.dateCreated);
		return n - i || r - a || O(e.dir, t.dir) || O(e.base, t.base);
	});
}
var F = /\{name(?::[^}]*)?\}/gi, I = "";
function L(e, t, n, r, i) {
	return e.render(t.replace(F, I), n, r).split(I).join(i);
}
function R(e) {
	let { lead: t } = e;
	return {
		filename: t.name,
		exif: t.meta.exif,
		dateCreated: t.meta.dateCreated,
		folderName: e.dir.split("/").pop() ?? ""
	};
}
function z(e, t, n, r) {
	let i = Math.max(0, t.seqStart - 1), a = i;
	return e.map((e) => {
		let o = e.files.map((e) => ({
			file: e,
			key: T({
				name: e.name,
				size: e.meta.size,
				exif: e.meta.exif,
				modified: e.meta.dateCreated
			})
		})).filter(({ key: e }) => !r(e)), s = R(e), c = {
			index: a,
			seqStart: t.seqStart - i
		}, l = L(n, t.nameTemplate, s, c, e.base) || e.base, u = n.renderFolder(t.folderTemplate, s, c), d = [t.baseFolder ?? "", u].filter(Boolean).join("/");
		return o.length > 0 && a++, {
			shot: e,
			folder: d,
			files: o.map(({ file: e, key: t }) => ({
				file: e,
				key: t,
				name: `${l}${D(e.name).ext}`
			})),
			skipped: e.files.length - o.length
		};
	});
}
function B(e) {
	return /\{(?:seq|letter)(?::[^}]*)?\}/i.test(e);
}
var V = 9999;
function H(e, t) {
	if (t === 1) return e;
	let { base: n, ext: r } = D(e);
	return `${n}-${t}${r}`;
}
async function U(e, t) {
	for (let n = 1; n <= V; n++) {
		let r = e.map((e) => H(e, n)), i = !0;
		for (let e of r) if (await t(e) || await t(`${D(e).base}.xmp`)) {
			i = !1;
			break;
		}
		if (i) return r;
	}
	return [...e];
}
//#endregion
//#region src/session.ts
var W = "card-ingest", G = {
	folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}",
	nameTemplate: "{name}",
	seqStart: 1,
	continueNumbering: !0,
	verify: !1,
	skipIngested: !0,
	offerOnInsert: !0,
	backupToken: null,
	backupName: null
}, K = "options", q = "sessions.folders", J = (e, t, n = `${t}s`) => `${e.toLocaleString()} ${e === 1 ? t : n}`;
function Y(e) {
	let t = e.settings.get(K, {});
	return {
		...G,
		...typeof t == "object" && t ? t : {}
	};
}
function X(e, t, n, r) {
	let i = [e === 0 ? "Nothing was copied." : `Copied ${J(e, "file")}.`];
	return t > 0 && i.push(`${J(t, "file")} couldn't be copied.`), n > 0 && i.push(`${J(n, "file")} ${n === 1 ? "wasn't" : "weren't"} backed up.`), r && i.push("Stopped before the rest."), i.join(" ");
}
function Z(e) {
	let t = E(e.settings), n = e.stores.create()(() => ({
		options: Y(e),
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
		captureFolder: e.variables.get(q)?.value?.capture ?? null
	})), r = null, i = null, a = null, o = null, s = null, c = (t) => (s?.close(), s = e.ui.notify(t), s), l = (t) => {
		n.setState({ options: t }), e.settings.set(K, t);
	};
	async function u(t, i = !1) {
		r?.abort();
		let a = new AbortController();
		r = a, n.setState({
			source: t,
			phase: "reading",
			read: null,
			shots: null,
			unreadable: 0,
			...i ? {} : {
				status: "",
				failures: []
			}
		});
		try {
			let r = await A(t.folder, {
				isSupported: e.library.isSupportedName,
				dcim: !0
			});
			if (a.signal.aborted) return;
			n.setState({ read: {
				done: 0,
				total: r.length
			} });
			let i = await j(r, (t) => e.library.readMetadata(t), (e) => n.setState({ read: {
				done: e,
				total: r.length
			} }), a.signal);
			if (a.signal.aborted) return;
			n.setState({
				shots: P(i.read),
				unreadable: i.unreadable.length,
				phase: "idle",
				read: null
			});
		} catch (e) {
			if (a.signal.aborted) return;
			let r = e instanceof Error ? e.message : String(e);
			n.setState({
				phase: "idle",
				read: null,
				shots: null,
				status: `${t.name} couldn't be read: ${r}`
			});
		} finally {
			r === a && (r = null);
		}
	}
	function d(e, t = !1) {
		if (n.getState().phase === "copying") return;
		let r = n.getState().cards.find((t) => t.id === e);
		r && u({
			kind: "card",
			id: r.id,
			name: r.name,
			folder: r.folder
		}, t);
	}
	let f = (e) => `Card ${e.name} is in. Its photos are ready to copy in the Card Ingest panel.`;
	function p() {
		let t = o;
		o = null;
		let { cards: r, options: i } = n.getState(), a = r.find((e) => e.id === t);
		a && i.offerOnInsert && (d(a.id, !0), e.ui.notify({
			message: f(a),
			tone: "info"
		}));
	}
	function m() {
		let { source: e, cards: t, phase: i } = n.getState();
		i === "copying" || e?.kind !== "card" || t.some((t) => t.id === e.id) || (r?.abort(), n.setState({
			source: null,
			shots: null,
			phase: "idle",
			read: null,
			unreadable: 0
		}));
	}
	function h(e) {
		n.setState({ cards: e });
		let { source: t, phase: r, options: i } = n.getState();
		if (a === null) {
			a = new Set(e.map((e) => e.id)), !t && e.length > 0 && d(e[0].id);
			return;
		}
		let s = e.filter((e) => !a.has(e.id));
		a = new Set(e.map((e) => e.id)), m(), o !== null && !e.some((e) => e.id === o) && (o = null);
		let l = s[s.length - 1];
		l && i.offerOnInsert && (r === "copying" ? o = l.id : (d(l.id), c({
			message: f(l),
			tone: "info"
		})));
	}
	let g = e.library.onMemoryCards(h), _ = e.variables.subscribe(q, (e) => n.setState({ captureFolder: e.value?.capture ?? null }));
	function v(r = n.getState()) {
		if (!r.shots) return [];
		let { folderTemplate: i, nameTemplate: a, seqStart: o, skipIngested: s } = r.options;
		return z(r.shots, {
			folderTemplate: i,
			nameTemplate: a,
			seqStart: o,
			baseFolder: r.captureFolder ?? ""
		}, e.naming, s ? (e) => t.has(e) : () => !1);
	}
	async function y(t) {
		let n = t.files.map((e) => e.name), r = e.stores.useProjectStore.getState().root;
		if (!r || n.length === 0) return n;
		let i = r;
		try {
			for (let e of t.folder.split("/").filter(Boolean)) i = await i.getDirectoryHandle(e);
		} catch (e) {
			if (e instanceof DOMException && e.name === "NotFoundError") return n;
			throw e;
		}
		return U(n, (t) => e.project.holds(i, t, { caseInsensitive: !0 }));
	}
	async function b() {
		let { backupToken: t, backupName: r } = n.getState().options;
		if (!t) return null;
		let i = await e.project.openKeptDirectory(t);
		if ("folder" in i) return i.folder;
		let a = r ?? "The backup folder";
		return i.problem === "unwritable" ? `${a} can't be written to.` : `${a} can't be found. Is its drive connected?`;
	}
	async function S(t) {
		let n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t);
		return n?.fileHandle ? n.fileHandle.getFile() : null;
	}
	function C(e) {
		s?.close(), s = null, n.setState({
			status: e,
			failures: []
		});
	}
	async function w() {
		let r = n.getState();
		if (r.phase !== "idle" || !r.source) return;
		if (!e.stores.useProjectStore.getState().root) return C("Open a project folder to copy the photos into.");
		let a = v(r).filter((e) => e.files.length > 0);
		if (a.length === 0) return C("Everything on this card has been copied already.");
		let o;
		try {
			let e = await b();
			if (typeof e == "string") return C(e);
			o = e;
		} catch {
			return C("The backup folder can't be opened just now. Try again in a moment.");
		}
		let s = new AbortController();
		i = s, n.setState({
			phase: "copying",
			copy: null,
			running: a,
			stopping: !1,
			status: "",
			failures: []
		});
		let u = c({
			message: `Copying from ${r.source.name}…`,
			progress: 0
		});
		try {
			let i = await x(a, {
				importFiles: e.library.importFiles,
				readImported: S,
				backup: o,
				backupHolds: (t, n) => e.project.holds(t, n, { caseInsensitive: !0 }),
				verify: r.options.verify,
				remember: (e) => {
					t.add(e), n.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 }));
				},
				onProgress: (e) => {
					n.setState({ copy: e }), u?.update({ progress: e.bytesTotal > 0 ? e.bytesDone / e.bytesTotal : 1 });
				},
				signal: s.signal
			}), d = n.getState().options, f = B(r.options.folderTemplate) || B(r.options.nameTemplate);
			d.continueNumbering && f && i.shotsDone > 0 && l({
				...d,
				seqStart: d.seqStart + i.shotsDone
			});
			let p = X(i.copied, i.failures.length, i.notBackedUp.length, i.cancelled), m = [...i.failures, ...i.notBackedUp];
			n.setState({
				status: p,
				failures: m
			}), u = null, c({
				message: p,
				tone: m.length > 0 ? "warning" : "success"
			});
		} finally {
			u?.close(), i = null, n.setState({
				phase: "idle",
				copy: null,
				running: null,
				stopping: !1
			}), m(), p();
		}
	}
	return {
		store: n,
		plan: v,
		landingNames: y,
		chooseCard: d,
		async chooseFolder() {
			if (n.getState().phase === "copying") return;
			let t = await e.project.pickDirectory(`${W}.source`);
			t && await u({
				kind: "folder",
				name: t.name,
				folder: t
			});
		},
		rescan() {
			let { source: e, phase: t } = n.getState();
			e && t !== "copying" && u(e);
		},
		start: w,
		cancel() {
			i && (i.abort(), n.setState({ stopping: !0 })), r && (r.abort(), n.setState({
				phase: "idle",
				read: null
			}));
		},
		setOption(e, t) {
			l({
				...n.getState().options,
				[e]: t
			});
		},
		async chooseBackup() {
			let { backupToken: t } = n.getState().options, r = await e.project.pickKeptDirectory(`${W}.backup`, t);
			r && (l({
				...n.getState().options,
				backupToken: r.token,
				backupName: r.folder.name
			}), t && t !== r.token && await e.project.forgetKeptDirectory(t));
		},
		async clearBackup() {
			let { backupToken: t } = n.getState().options;
			l({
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
			g(), _(), o = null, r?.abort(), i?.abort();
		}
	};
}
//#endregion
//#region src/index.tsx
var Q = `${W}.panel`, $ = null;
function ee(t) {
	n(t);
	let r = Z(t);
	$ = r, t.registerPanel({
		id: Q,
		title: "Card Ingest",
		component: () => /* @__PURE__ */ e.createElement(g, { session: r }),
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
		fields: a
	});
}
function te() {
	$?.dispose(), $ = null;
}
//#endregion
export { Q as PANEL_ID, ee as activate, te as deactivate };

//# sourceMappingURL=index.js.map