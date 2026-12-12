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
function l(e) {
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
var u = /[-_ .]/;
function d(e, t, n, r, i) {
	let a = e.slice(0, n), o = e.slice(r), s = a && !u.test(a.slice(-1)) ? i : "", c = o && !u.test(o[0]) ? i : "", l = `${a}${s}${t}`;
	return {
		value: `${l}${c}${o}`,
		caret: l.length
	};
}
var f = 3e3;
function p(n, r, i) {
	let a = t.stores.useCatalogStore((e) => e.photos.length), o = r ? [r.folder, ...r.files.map((e) => e.name)].join(" ") : "", [s, c] = e.useState(null);
	return e.useEffect(() => {
		if (!r || i) return;
		let e = !0, t = () => n.landingNames(r).then((t) => e && c((e) => e?.key === o && e.name === t[0] ? e : {
			key: o,
			name: t[0]
		}), () => e && c(null));
		t();
		let a = setInterval(() => document.hidden || void t(), f);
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
function m({ session: n }) {
	let r = t.i18n.useT(), { Button: i, Select: a, TextInput: u, NumberInput: f, Toggle: m, Field: h, Section: g, ProgressBar: _, Row: v, Stack: y, Text: b } = t.ui, { options: x, cards: S, source: C, phase: w, read: T, shots: E, copy: D, running: O, stopping: k, status: A, failures: j, unreadable: M, ledgerVersion: N, captureFolder: P } = n.store(), F = e.useMemo(() => n.plan(), [
		n,
		E,
		x,
		N,
		P
	]), I = O ?? F, L = e.useRef(null), R = w === "copying", { files: z, bytes: B, skipped: V } = l(I), H = I.find((e) => e.files.length > 0), U = w !== "idle", W = p(n, H, R), G = [...S.map((e) => ({
		value: e.id,
		label: r("Card {name}", { name: e.name })
	})), ...C?.kind === "folder" ? [{
		value: s,
		label: C.name
	}] : []], K = C?.kind === "card" ? C.id : C ? s : "", q = t.naming.tokens.map((e) => ({
		title: e.group,
		items: e.tokens.map((e) => ({
			value: e.insert,
			label: `${e.label} · ${e.sample}`
		}))
	})), J = (e) => {
		let r = x.nameTemplate, i = L.current, a = Math.min(i?.start ?? r.length, r.length), s = d(r, e, a, Math.min(Math.max(i?.end ?? a, a), r.length), o(t.settings));
		L.current = {
			start: s.caret,
			end: s.caret
		}, n.setOption("nameTemplate", s.value);
	}, Y = "";
	return C ? w === "reading" ? Y = T ? r("Reading {done} of {total}…", {
		done: T.done.toLocaleString(),
		total: T.total.toLocaleString()
	}) : r("Looking for photos…") : E && E.length === 0 ? Y = r("{name} has no photos.", { name: C.name }) : E && (Y = z > 0 ? r("{count} files to copy, {size}", {
		count: z,
		size: c(B)
	}) : r("Everything here has been copied already."), V > 0 && z > 0 && (Y += ` · ${r("{count} already copied", { count: V })}`), M > 0 && (Y += ` · ${r("{count} files couldn't be read", { count: M })}`)) : Y = S.length === 0 ? r("Put a memory card in, or choose a folder.") : r("Pick a card to copy from, or choose a folder."), /* @__PURE__ */ e.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ e.createElement(y, { gap: 12 }, /* @__PURE__ */ e.createElement(g, {
		title: r("Source"),
		right: /* @__PURE__ */ e.createElement(i, {
			variant: "ghost",
			size: "sm",
			disabled: !C || U,
			onClick: () => n.rescan(),
			title: r("Look at the source again")
		}, r("Rescan"))
	}, /* @__PURE__ */ e.createElement(y, { gap: 6 }, /* @__PURE__ */ e.createElement(v, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 120px",
		minWidth: 0
	} }, /* @__PURE__ */ e.createElement(a, {
		value: K,
		onChange: (e) => e !== s && n.chooseCard(e),
		options: G,
		placeholder: S.length > 0 ? r("Pick a card") : r("No card"),
		disabled: R || G.length === 0,
		ariaLabel: r("Source")
	})), /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: R,
		onClick: () => void n.chooseFolder(),
		title: r("Copy from a folder instead of a card")
	}, r("Choose folder…"))), w === "reading" && /* @__PURE__ */ e.createElement(_, {
		value: T && T.total > 0 ? T.done / T.total : 0,
		label: r("Reading the card")
	}), Y && /* @__PURE__ */ e.createElement(b, { tone: "muted" }, Y))), /* @__PURE__ */ e.createElement(g, { title: r("Destination") }, /* @__PURE__ */ e.createElement(y, { gap: 8 }, /* @__PURE__ */ e.createElement(h, { label: r("Project folder") }, /* @__PURE__ */ e.createElement(u, {
		value: x.folderTemplate,
		onChange: (e) => n.setOption("folderTemplate", e),
		disabled: R,
		"aria-label": r("Project folder"),
		title: r("The folder in the project each photo goes to, \"/\" between folders. Empty for the project's own folder. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.")
	})), /* @__PURE__ */ e.createElement(h, { label: r("File name") }, /* @__PURE__ */ e.createElement(y, { gap: 4 }, /* @__PURE__ */ e.createElement(u, {
		value: x.nameTemplate,
		onChange: (e) => n.setOption("nameTemplate", e),
		onSelect: (e) => {
			let t = e.currentTarget, n = t.selectionStart ?? t.value.length;
			L.current = {
				start: n,
				end: t.selectionEnd ?? n
			};
		},
		disabled: R,
		"aria-label": r("File name"),
		title: r("Each photo's new name, without its extension. {name} keeps the card's name as it is. A RAW and its JPEG get one name. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.")
	}), /* @__PURE__ */ e.createElement(a, {
		value: "",
		onChange: J,
		groups: q,
		placeholder: r("Add a token…"),
		disabled: R,
		ariaLabel: r("Add a token to the file name")
	}))), /* @__PURE__ */ e.createElement(h, { label: r("Start number") }, /* @__PURE__ */ e.createElement(v, {
		gap: 12,
		align: "center"
	}, /* @__PURE__ */ e.createElement(f, {
		value: x.seqStart,
		onChange: (e) => n.setOption("seqStart", Math.max(0, Math.round(e))),
		min: 0,
		disabled: R,
		"aria-label": r("Start number"),
		title: r("What {seq} and {letter} count from (1 is a)")
	}), /* @__PURE__ */ e.createElement(m, {
		checked: x.continueNumbering,
		onChange: (e) => n.setOption("continueNumbering", e),
		label: r("Continue"),
		ariaLabel: r("Continue numbering"),
		disabled: R,
		title: r("After an ingest, the start number moves on past the numbers it used")
	}))), H && W && /* @__PURE__ */ e.createElement(b, {
		tone: "muted",
		title: r("Where the first photo will go: {path}", { path: [H.folder, W].filter(Boolean).join("/") })
	}, H.folder && /* @__PURE__ */ e.createElement(b, {
		tone: "muted",
		truncate: !0
	}, H.folder, "/"), /* @__PURE__ */ e.createElement(b, {
		tone: "muted",
		truncate: !0
	}, W)))), /* @__PURE__ */ e.createElement(g, { title: r("Backup") }, /* @__PURE__ */ e.createElement(v, {
		gap: 6,
		wrap: !0
	}, /* @__PURE__ */ e.createElement("div", { style: {
		flex: "1 1 80px",
		minWidth: 0
	} }, x.backupName ? /* @__PURE__ */ e.createElement(b, {
		truncate: !0,
		title: x.backupName
	}, x.backupName) : /* @__PURE__ */ e.createElement(b, { tone: "muted" }, r("None"))), /* @__PURE__ */ e.createElement(v, { gap: 6 }, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: R,
		onClick: () => void n.chooseBackup(),
		title: r("A second folder, on another drive, that gets a copy of every file as it is copied")
	}, x.backupName ? r("Change…") : r("Choose…")), x.backupName && /* @__PURE__ */ e.createElement(i, {
		variant: "ghost",
		size: "sm",
		disabled: R,
		onClick: () => void n.clearBackup()
	}, r("Remove"))))), /* @__PURE__ */ e.createElement(g, { title: r("Options") }, /* @__PURE__ */ e.createElement(y, { gap: 6 }, /* @__PURE__ */ e.createElement(m, {
		checked: x.verify,
		onChange: (e) => n.setOption("verify", e),
		label: r("Verify copies"),
		disabled: R,
		title: r("Read every copy back and compare it with the card. Slower.")
	}), /* @__PURE__ */ e.createElement(m, {
		checked: x.skipIngested,
		onChange: (e) => n.setOption("skipIngested", e),
		label: r("Skip files already copied"),
		disabled: R,
		title: r("Files copied off a card before are left out, so putting a card in again copies only what is new")
	}), /* @__PURE__ */ e.createElement(m, {
		checked: x.offerOnInsert,
		onChange: (e) => n.setOption("offerOnInsert", e),
		label: r("Offer new cards"),
		disabled: R,
		title: r("When a card is put in, make it the source and say so")
	}), /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: U || n.ingestedCount() === 0,
		onClick: () => n.forgetIngested(),
		title: r("Forget which files were copied before, so they can be copied again")
	}, r("Forget copied files"))))), /* @__PURE__ */ e.createElement(y, { gap: 6 }, /* @__PURE__ */ e.createElement(i, {
		variant: "primary",
		full: !0,
		disabled: U || z === 0,
		onClick: () => void n.start()
	}, z > 0 ? r("Copy {count} files", { count: z }) : r("Copy")), R && /* @__PURE__ */ e.createElement("div", null, /* @__PURE__ */ e.createElement(i, {
		variant: "secondary",
		size: "sm",
		disabled: k,
		onClick: () => n.cancel(),
		title: r("Stop after the photo being copied")
	}, r("Stop"))), D && /* @__PURE__ */ e.createElement(_, {
		value: D.bytesTotal > 0 ? D.bytesDone / D.bytesTotal : 0,
		label: r("Copying")
	}), D && /* @__PURE__ */ e.createElement(b, { tone: "muted" }, r("{done} of {count} files, {bytesDone} of {bytesTotal}", {
		done: D.filesDone.toLocaleString(),
		count: D.filesTotal,
		bytesDone: c(D.bytesDone),
		bytesTotal: c(D.bytesTotal)
	})), A && /* @__PURE__ */ e.createElement(b, null, A), j.length > 0 && /* @__PURE__ */ e.createElement(y, { gap: 6 }, j.slice(0, 20).map((t, n) => /* @__PURE__ */ e.createElement(b, {
		key: `${t.name}-${n}`,
		tone: "secondary"
	}, r("{name}: {reason}", {
		name: t.name,
		reason: t.reason
	}))), j.length > 20 && /* @__PURE__ */ e.createElement(b, { tone: "secondary" }, r("and {count} more", { count: (j.length - 20).toLocaleString() }))))));
}
//#endregion
//#region src/text.ts
var h = {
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
	}
}, g = new Intl.PluralRules("en"), _ = (e, t) => {
	let n = t?.count, r = Object.hasOwn(h, e) ? h[e] : void 0;
	return (r && typeof n == "number" ? g.select(n) === "one" ? r.one : r.other : e).replace(/\{(\w+)\}/g, (e, n) => t?.[n] === void 0 ? e : String(t[n]));
}, v = (e) => e instanceof Error ? e.message : String(e);
async function y(e, t) {
	if (!t || e.size !== t.size) return !1;
	let [n, r] = await Promise.all([e.arrayBuffer(), t.arrayBuffer()]), i = new Uint8Array(n), a = new Uint8Array(r);
	for (let e = 0; e < i.length; e++) if (i[e] !== a[e]) return !1;
	return !0;
}
async function b(e, t) {
	let n = e;
	for (let e of t.split("/").filter(Boolean)) n = await n.getDirectoryHandle(e, { create: !0 });
	return n;
}
async function x(e, t, n, r, i, a, o, s) {
	try {
		let c = await b(e, t);
		if (await o(c, n)) return n === r ? s("A file of that name is already in the backup folder, so it wasn't backed up.") : s("“{name}” is already in the backup folder, so it wasn't backed up.", { name: n });
		let l = await c.getFileHandle(n, { create: !0 }), u = await l.createWritable();
		return await u.write(i), await u.close(), a && !await y(i, await l.getFile()) ? s("The backup copy didn't match the card.") : null;
	} catch (e) {
		return s("Couldn't back it up: {error}", { error: v(e) });
	}
}
async function S(e, t) {
	let n = t.t ?? _, r = e.filter((e) => e.files.length > 0), i = {
		filesDone: 0,
		filesTotal: r.reduce((e, t) => e + t.files.length, 0),
		bytesDone: 0,
		bytesTotal: r.reduce((e, t) => e + t.files.reduce((e, t) => e + t.file.meta.size, 0), 0)
	}, a = {
		copied: 0,
		shotsDone: 0,
		shotsCopied: 0,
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
		for (let { file: t, key: i, name: a } of e.files) try {
			r.push({
				name: a,
				key: i,
				source: t.name,
				data: await t.handle.getFile()
			});
		} catch (e) {
			o(t.name, n("Couldn't read it from the card: {error}", { error: v(e) }));
		}
		let s = r.length > 0 ? await t.importFiles(r.map(({ name: e, data: t }) => ({
			name: e,
			data: t
		})), {
			folder: e.folder || void 0,
			unique: !0
		}) : [], c = [];
		for (let [i, l] of s.entries()) {
			let { source: s, key: u, data: d } = r[i];
			if ("error" in l) {
				o(s, l.error);
				continue;
			}
			let f = l.savedAs ?? l.name;
			if (t.verify && !await y(d, await t.readImported(l.id).catch(() => null))) {
				o(s, n("The copy in the project didn't match the card."));
				continue;
			}
			c.push(u);
			let p = t.backup ? await x(t.backup, e.folder, f, s, d, t.verify, t.backupHolds, n) : null;
			p && a.notBackedUp.push({
				name: s,
				reason: p
			});
		}
		c.length > 0 && (t.remember(c), a.shotsCopied++), a.copied += c.length, a.shotsDone++, i.filesDone += e.files.length, i.bytesDone += e.files.reduce((e, t) => e + t.file.meta.size, 0), t.onProgress?.({ ...i });
	}
	return t.signal?.aborted && (a.cancelled = !0), a;
}
//#endregion
//#region src/ledger.ts
var C = "ingested", w = 5e4;
function T(e) {
	let t = 3735928559, n = 1103547991;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 2654435761), n = Math.imul(n ^ i, 1597334677);
	}
	return t = Math.imul(t ^ t >>> 16, 2246822507) ^ Math.imul(n ^ n >>> 13, 3266489909), n = Math.imul(n ^ n >>> 16, 2246822507) ^ Math.imul(t ^ t >>> 13, 3266489909), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function E(e) {
	let { exif: t } = e, n = t.dateTimeOriginal ? `${t.dateTimeOriginal}.${t.subSecTimeOriginal ?? ""}` : `m${e.modified ?? ""}`;
	return T([
		e.name.toLowerCase(),
		e.size,
		n,
		t.bodySerial ?? "",
		t.cameraModel ?? ""
	].join("\0"));
}
function D(e) {
	let t = e.get(C, []), n = new Set(Array.isArray(t) ? t.filter((e) => typeof e == "string") : []), r = () => e.set(C, [...n]);
	return {
		has: (e) => n.has(e),
		add(e) {
			let t = !1;
			for (let r of e) n.has(r) || (n.add(r), t = !0);
			if (!t) return;
			let i = n.size - w;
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
function O(e) {
	let t = e.lastIndexOf(".");
	return t > 0 ? {
		base: e.slice(0, t),
		ext: e.slice(t)
	} : {
		base: e,
		ext: ""
	};
}
var k = (e, t) => e < t ? -1 : +(e > t);
async function A(e) {
	for await (let t of e.values()) if (t.kind === "directory" && t.name.toUpperCase() === "DCIM") return t;
	return null;
}
async function j(e, t) {
	let n = t.dcim ? await A(e) : null, r = [], i = async (e, n) => {
		for await (let a of e.values()) a.name.startsWith(".") || (a.kind === "directory" ? await i(a, n ? `${n}/${a.name}` : a.name) : t.isSupported(a.name) && r.push({
			handle: a,
			dir: n,
			name: a.name
		}));
	};
	return await i(n ?? e, n ? n.name : ""), r.sort((e, t) => k(e.dir, t.dir) || k(e.name, t.name));
}
async function M(e, t, n, r) {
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
function N(e, t) {
	if (t === void 0) return [Infinity, 0];
	let n = (e.subSecTimeOriginal ?? "").replace(/\D/g, "");
	return [Math.floor(t / 1e3), n ? Number(`0.${n}`) : 0];
}
function P(e) {
	return [...e].sort((e, t) => Number(!e.meta.exif.dateTimeOriginal) - Number(!t.meta.exif.dateTimeOriginal) || t.meta.size - e.meta.size)[0];
}
function F(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = `${n.dir}\0${O(n.name).base.toLowerCase()}`, r = t.get(e);
		r ? r.push(n) : t.set(e, [n]);
	}
	return [...t.values()].map((e) => {
		let t = [...e].sort((e, t) => k(e.name, t.name)), n = P(t);
		return {
			dir: n.dir,
			base: O(n.name).base,
			files: t,
			lead: n
		};
	}).sort((e, t) => {
		let [n, r] = N(e.lead.meta.exif, e.lead.meta.dateCreated), [i, a] = N(t.lead.meta.exif, t.lead.meta.dateCreated);
		return n - i || r - a || k(e.dir, t.dir) || k(e.base, t.base);
	});
}
var I = /\{name(?::[^}]*)?\}/gi, L = "";
function R(e, t, n, r, i) {
	return e.render(t.replace(I, L), n, r).split(L).join(i);
}
function z(e) {
	let { lead: t } = e;
	return {
		filename: t.name,
		exif: t.meta.exif,
		dateCreated: t.meta.dateCreated,
		folderName: e.dir.split("/").pop() ?? ""
	};
}
function B(e, t, n, r) {
	let i = Math.max(0, t.seqStart - 1), a = i;
	return e.map((e) => {
		let o = e.files.map((e) => ({
			file: e,
			key: E({
				name: e.name,
				size: e.meta.size,
				exif: e.meta.exif,
				modified: e.meta.dateCreated
			})
		})).filter(({ key: e }) => !r(e)), s = z(e), c = {
			index: a,
			seqStart: t.seqStart - i
		}, l = R(n, t.nameTemplate, s, c, e.base) || e.base, u = n.renderFolder(t.folderTemplate, s, c), d = [t.baseFolder ?? "", u].filter(Boolean).join("/");
		return o.length > 0 && a++, {
			shot: e,
			folder: d,
			files: o.map(({ file: e, key: t }) => ({
				file: e,
				key: t,
				name: `${l}${O(e.name).ext}`
			})),
			skipped: e.files.length - o.length
		};
	});
}
function V(e) {
	return /\{(?:seq|letter)(?::[^}]*)?\}/i.test(e);
}
var H = 9999;
function U(e, t) {
	if (t === 1) return e;
	let { base: n, ext: r } = O(e);
	return `${n}-${t}${r}`;
}
async function W(e, t) {
	for (let n = 1; n <= H; n++) {
		let r = e.map((e) => U(e, n)), i = !0;
		for (let e of r) if (await t(e) || await t(`${O(e).base}.xmp`)) {
			i = !1;
			break;
		}
		if (i) return r;
	}
	return [...e];
}
//#endregion
//#region src/session.ts
var G = "card-ingest", K = {
	folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}",
	nameTemplate: "{name}",
	seqStart: 1,
	continueNumbering: !0,
	verify: !1,
	skipIngested: !0,
	offerOnInsert: !0,
	backupToken: null,
	backupName: null
}, q = "options", J = "sessions.folders";
function Y(e) {
	let t = e.settings.get(q, {});
	return {
		...K,
		...typeof t == "object" && t ? t : {}
	};
}
function X(e, t, n, r, i) {
	let a = [t === 0 ? e("Nothing was copied.") : e("Copied {count} files.", { count: t })];
	return n > 0 && a.push(e("{count} files couldn't be copied.", { count: n })), r > 0 && a.push(e("{count} files weren't backed up.", { count: r })), i && a.push(e("Stopped before the rest.")), a.join(" ");
}
function Z(e) {
	let t = (t, n) => e.i18n.t(t, n), n = D(e.settings), r = e.stores.create()(() => ({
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
		captureFolder: e.variables.get(J)?.value?.capture ?? null
	})), i = null, a = null, o = null, s = null, c = null, l = (t) => (c?.close(), c = e.ui.notify(t), c), u = (t) => {
		r.setState({ options: t }), e.settings.set(q, t);
	};
	async function d(n, a = !1) {
		i?.abort();
		let o = new AbortController();
		i = o, r.setState({
			source: n,
			phase: "reading",
			read: null,
			shots: null,
			unreadable: 0,
			...a ? {} : {
				status: "",
				failures: []
			}
		});
		try {
			let t = await j(n.folder, {
				isSupported: e.library.isSupportedName,
				dcim: !0
			});
			if (o.signal.aborted) return;
			r.setState({ read: {
				done: 0,
				total: t.length
			} });
			let i = await M(t, (t) => e.library.readMetadata(t), (e) => r.setState({ read: {
				done: e,
				total: t.length
			} }), o.signal);
			if (o.signal.aborted) return;
			r.setState({
				shots: F(i.read),
				unreadable: i.unreadable.length,
				phase: "idle",
				read: null
			});
		} catch (e) {
			if (o.signal.aborted) return;
			let i = e instanceof Error ? e.message : String(e);
			r.setState({
				phase: "idle",
				read: null,
				shots: null,
				status: t("{name} couldn't be read: {reason}", {
					name: n.name,
					reason: i
				})
			});
		} finally {
			i === o && (i = null);
		}
	}
	function f(e, t = !1) {
		if (r.getState().phase === "copying") return;
		let n = r.getState().cards.find((t) => t.id === e);
		n && d({
			kind: "card",
			id: n.id,
			name: n.name,
			folder: n.folder
		}, t);
	}
	let p = (e) => t("Card {name} is in. Its photos are ready to copy in the Card Ingest panel.", { name: e.name });
	function m() {
		let t = s;
		s = null;
		let { cards: n, options: i } = r.getState(), a = n.find((e) => e.id === t);
		a && i.offerOnInsert && (f(a.id, !0), e.ui.notify({
			message: p(a),
			tone: "info"
		}));
	}
	function h() {
		let { source: e, cards: t, phase: n } = r.getState();
		n === "copying" || e?.kind !== "card" || t.some((t) => t.id === e.id) || (i?.abort(), r.setState({
			source: null,
			shots: null,
			phase: "idle",
			read: null,
			unreadable: 0
		}));
	}
	function g(e) {
		r.setState({ cards: e });
		let { source: t, phase: n, options: i } = r.getState();
		if (o === null) {
			o = new Set(e.map((e) => e.id)), !t && e.length > 0 && f(e[0].id);
			return;
		}
		let a = e.filter((e) => !o.has(e.id));
		o = new Set(e.map((e) => e.id)), h(), s !== null && !e.some((e) => e.id === s) && (s = null);
		let c = a[a.length - 1];
		c && i.offerOnInsert && (n === "copying" ? s = c.id : (f(c.id), l({
			message: p(c),
			tone: "info"
		})));
	}
	let _ = e.library.onMemoryCards(g), v = e.variables.subscribe(J, (e) => r.setState({ captureFolder: e.value?.capture ?? null }));
	function y(t = r.getState()) {
		if (!t.shots) return [];
		let { folderTemplate: i, nameTemplate: a, seqStart: o, skipIngested: s } = t.options;
		return B(t.shots, {
			folderTemplate: i,
			nameTemplate: a,
			seqStart: o,
			baseFolder: t.captureFolder ?? ""
		}, e.naming, s ? (e) => n.has(e) : () => !1);
	}
	async function b(t) {
		let n = t.files.map((e) => e.name), r = e.stores.useProjectStore.getState().root;
		if (!r || n.length === 0) return n;
		let i = r;
		try {
			for (let e of t.folder.split("/").filter(Boolean)) i = await i.getDirectoryHandle(e);
		} catch (e) {
			if (e instanceof DOMException && e.name === "NotFoundError") return n;
			throw e;
		}
		return W(n, (t) => e.project.holds(i, t, { caseInsensitive: !0 }));
	}
	async function x() {
		let { backupToken: n, backupName: i } = r.getState().options;
		if (!n) return null;
		let a = await e.project.openKeptDirectory(n);
		return "folder" in a ? a.folder : a.problem === "unwritable" ? i ? t("{name} can't be written to.", { name: i }) : t("The backup folder can't be written to.") : i ? t("{name} can't be found. Is its drive connected?", { name: i }) : t("The backup folder can't be found. Is its drive connected?");
	}
	async function C(t) {
		let n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t);
		return n?.fileHandle ? n.fileHandle.getFile() : null;
	}
	function w(e) {
		c?.close(), c = null, r.setState({
			status: e,
			failures: []
		});
	}
	async function T() {
		let i = r.getState();
		if (i.phase !== "idle" || !i.source) return;
		if (!e.stores.useProjectStore.getState().root) return w(t("Open a project folder to copy the photos into."));
		let o = y(i).filter((e) => e.files.length > 0);
		if (o.length === 0) return w(t("Everything on this card has been copied already."));
		let s;
		try {
			let e = await x();
			if (typeof e == "string") return w(e);
			s = e;
		} catch {
			return w(t("The backup folder can't be opened just now. Try again in a moment."));
		}
		let c = new AbortController();
		a = c, r.setState({
			phase: "copying",
			copy: null,
			running: o,
			stopping: !1,
			status: "",
			failures: []
		});
		let d = l({
			message: t("Copying from {name}…", { name: i.source.name }),
			progress: 0
		});
		try {
			let a = await S(o, {
				importFiles: e.library.importFiles,
				readImported: C,
				backup: s,
				backupHolds: (t, n) => e.project.holds(t, n, { caseInsensitive: !0 }),
				verify: i.options.verify,
				remember: (e) => {
					n.add(e), r.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 }));
				},
				onProgress: (e) => {
					r.setState({ copy: e }), d?.update({ progress: e.bytesTotal > 0 ? e.bytesDone / e.bytesTotal : 1 });
				},
				signal: c.signal,
				t
			}), f = r.getState().options, p = V(i.options.folderTemplate) || V(i.options.nameTemplate);
			f.continueNumbering && p && a.shotsDone > 0 && u({
				...f,
				seqStart: f.seqStart + a.shotsDone
			});
			let m = X(t, a.copied, a.failures.length, a.notBackedUp.length, a.cancelled), h = [...a.failures, ...a.notBackedUp];
			r.setState({
				status: m,
				failures: h
			}), d = null, l({
				message: m,
				tone: h.length > 0 ? "warning" : "success"
			});
		} finally {
			d?.close(), a = null, r.setState({
				phase: "idle",
				copy: null,
				running: null,
				stopping: !1
			}), h(), m();
		}
	}
	return {
		store: r,
		plan: y,
		landingNames: b,
		chooseCard: f,
		async chooseFolder() {
			if (r.getState().phase === "copying") return;
			let t = await e.project.pickDirectory(`${G}.source`);
			t && await d({
				kind: "folder",
				name: t.name,
				folder: t
			});
		},
		rescan() {
			let { source: e, phase: t } = r.getState();
			e && t !== "copying" && d(e);
		},
		start: T,
		cancel() {
			a && (a.abort(), r.setState({ stopping: !0 })), i && (i.abort(), r.setState({
				phase: "idle",
				read: null
			}));
		},
		setOption(e, t) {
			u({
				...r.getState().options,
				[e]: t
			});
		},
		async chooseBackup() {
			let { backupToken: t } = r.getState().options, n = await e.project.pickKeptDirectory(`${G}.backup`, t);
			n && (u({
				...r.getState().options,
				backupToken: n.token,
				backupName: n.folder.name
			}), t && t !== n.token && await e.project.forgetKeptDirectory(t));
		},
		async clearBackup() {
			let { backupToken: t } = r.getState().options;
			u({
				...r.getState().options,
				backupToken: null,
				backupName: null
			}), t && await e.project.forgetKeptDirectory(t);
		},
		forgetIngested() {
			n.clear(), r.setState((e) => ({ ledgerVersion: e.ledgerVersion + 1 }));
		},
		ingestedCount: () => n.size(),
		dispose() {
			_(), v(), s = null, i?.abort(), a?.abort();
		}
	};
}
//#endregion
//#region src/index.tsx
var Q = `${G}.panel`, $ = null;
function ee(t) {
	n(t);
	let r = Z(t);
	$ = r, t.registerPanel({
		id: Q,
		title: "Card Ingest",
		component: () => /* @__PURE__ */ e.createElement(m, { session: r }),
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