import { useEffect, useState } from "react";
import { SkidsApiError } from "../../../api/client";
import type { AtlasItemDetailResponse } from "../../../api/types";

/** Full library access ended: the API answers 403 LIBRARY_PREVIEW and the parent is offered membership. */
export function isLibraryPreviewError(error: unknown): boolean {
  return error instanceof SkidsApiError && error.status === 403 && error.code === "LIBRARY_PREVIEW";
}

/** SKIDS Atlas reader for stories, practices and chapters (ported from the platform parent app). */
export function AtlasReader({ id, age, back, loadItem, onLibraryPreview }: { id: string; age: number | null; back: () => void; loadItem: (id: string) => Promise<AtlasItemDetailResponse>; onLibraryPreview: () => void }) {
  const [it, setIt] = useState<AtlasItemDetailResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ticks, setTicks] = useState<Record<number, boolean>>(() => { try { return JSON.parse(localStorage.getItem("skids-steps-" + id) ?? "{}"); } catch { return {}; } });
  useEffect(() => {
    setIt(null);
    setErr(null);
    let active = true;
    const req = loadItem(id);
    req.then((d) => { if (active) setIt(d); }).catch((e: unknown) => {
      if (!active) return;
      if (isLibraryPreviewError(e)) { onLibraryPreview(); return; }
      setErr(e instanceof Error ? e.message : "We could not open this Atlas item.");
    });
    return () => { active = false; };
  }, [id, loadItem, onLibraryPreview]);
  const tick = (i: number, v: boolean) => { const n = { ...ticks, [i]: v }; setTicks(n); try { localStorage.setItem("skids-steps-" + id, JSON.stringify(n)); } catch { /* private mode */ } };
  if (err) return <><button className="link" onClick={back}>← Back</button><div className="card">{err}</div></>;
  if (!it) return <div className="center">Opening…</div>;
  const c = it.content as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const scene = c.scene as { slug?: string; dir?: string; lines?: string[][]; beat?: string; means?: string; ask?: string } | undefined;
  return <>
    <button className="link" onClick={back}>← Back</button>
    <div className="card reader">
      {it.imageUrl && <img src={it.imageUrl} alt={it.imageAlt ?? ""} />}
      <span className={`kind k-${it.type}`}>{it.type === "practice" ? "Try this" : it.type === "chapter" ? "Chapter" : "Read"}</span>
      <h3>{it.title}</h3>
      {it.type === "story" && scene && <>
        {c.label && c.label !== it.title && <p style={{ margin: "0 0 8px" }}><b>{String(c.label)}</b></p>}
        {c.body && <p style={{ margin: "0 0 10px" }}>{String(c.body)}</p>}
        <div className="scene"><div className="eyebrow">{scene.slug}</div><div>{scene.dir}</div>{(scene.lines ?? []).map(([w, t], i) => <div key={i}><div className="who">{w}</div>{t}</div>)}{scene.beat && <i>{scene.beat}</i>}</div>
        {scene.means && <div><h4>What it may mean</h4><p style={{ margin: "2px 0 0" }}>{scene.means}</p></div>}
        {scene.ask && <div><h4>What your doctor may ask</h4><p style={{ margin: "2px 0 0" }}>{scene.ask}</p></div>}
        {Array.isArray(c.nurture) && <div><h4>How to nurture</h4>{(c.nurture as Array<{ title: string; body: string }>).map((n, i) => <p key={i} style={{ margin: "6px 0 0" }}><b>{n.title}.</b> {n.body}</p>)}</div>}
        {Array.isArray(c.flags) && <div className="safety"><b>Get help quickly</b>{(c.flags as Array<{ title: string; body: string }>).map((f, i) => <p key={i} style={{ margin: "6px 0 0" }}><b>{f.title}.</b> {f.body}</p>)}</div>}
      </>}
      {it.type === "practice" && (() => {
        const steps = (Array.isArray(c.steps) ? c.steps : []) as Array<{ title: string; body: string }>;
        const letters = steps.map((s) => /^([A-Z])\s*·\s*(.+)$/.exec(s.title)).filter(Boolean) as RegExpExecArray[];
        const acronym = letters.length === steps.length && steps.length > 1 ? letters.map((m) => m[1]).join("") : null;
        return <>
          <div className="part"><div className="eyebrow">1 · Learn</div>
            {c.hook && <div className="hook">{c.hook}</div>}
            {Array.isArray(c.people) && <div className="muted">{(c.people as string[]).join(" · ")} · a fictional family</div>}
            {Array.isArray(c.before) && <div className="scene"><div className="eyebrow">The familiar moment</div>{(c.before as Array<{ role: string; text: string }>).map((x, i) => <div key={i}>{x.role !== "action" && <div className="who">{x.role}</div>}{x.text}</div>)}</div>}
            {Array.isArray(c.after) && <div className="scene after"><div className="eyebrow">A different start</div>{(c.after as Array<{ role: string; text: string }>).map((x, i) => <div key={i}>{x.role !== "action" && <div className="who">{x.role}</div>}{x.text}</div>)}</div>}
          </div>
          <div className="part"><div className="eyebrow">2 · Why</div>
            {c.change && <p style={{ margin: 0 }}><b>What changed.</b> {c.change}</p>}
            {Array.isArray(c.myth) && <div className="myth"><div className="bad"><b>Myth</b><br />{c.myth[0]}</div><div className="good"><b>What helps</b><br />{c.myth[1]}</div></div>}
          </div>
          <div className="part"><div className="eyebrow">3 · How</div>
            {c.setting && <p className="muted" style={{ margin: 0 }}>When and where: {c.setting}</p>}
            {c.first && <p style={{ margin: 0 }}><b>Start small.</b> {c.first}</p>}
            {steps.map((s, i) => <label className="step" key={i}><input type="checkbox" checked={!!ticks[i]} onChange={(e) => tick(i, e.target.checked)} /><span><b>{s.title}</b><br />{s.body}</span></label>)}
            {c.notice && <p style={{ margin: 0 }}><b>Notice and adapt.</b> {c.notice}</p>}
            {c.boundary && <div className="safety"><b>Keep it suitable.</b> {c.boundary}</div>}
          </div>
          <div className="part takeaway"><div className="eyebrow">4 · Takeaway</div>
            {acronym && <><div className="acronym">{acronym.split("").map((l, i) => <span key={i}>{l}</span>)}</div>
              <div className="acro-words">{letters.map((m, i) => <span key={i}><b>{m[1]}</b> {m[2]}</span>)}</div></>}
            {it.cardUrl && <img className="card-img" src={it.cardUrl} alt={`${it.title}: phone reminder card`} loading="lazy" />}
            {c.illustrationCaption && <p className="muted" style={{ margin: "6px 0 0" }}>{String(c.illustrationCaption)}</p>}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>{it.cardUrl && <a className="link" href={it.cardUrl} target="_blank" rel="noreferrer">Save the phone card ↗</a>}{it.pdfUrl && <a className="link" href={it.pdfUrl} target="_blank" rel="noreferrer">Printable practice sheet ↗</a>}</div>
          </div>
        </>;
      })()}
      {it.type === "chapter" && (() => {
        const band = age == null ? "6-12" : age < 3 ? "0-2" : age < 6 ? "3-5" : age < 13 ? "6-12" : "13+";
        const bands = (c.ageBands ?? []) as Array<{ id: string; label: string; note: string }>;
        const tl = (c.timeline ?? {}) as Record<string, { title: string; body: string }>;
        const tri = (c.triage ?? {}) as { normal?: string[]; watch?: string[]; ask?: string[] };
        return <>
          {tl[band] && <div className="atage"><span>At {bands.find((x) => x.id === band)?.label ?? band}{age != null ? ` · your child` : ""}</span><b>{tl[band].title}</b><p>{tl[band].body}</p></div>}
          {c.lede && <p style={{ margin: 0 }}>{String(c.lede)}</p>}
          {Array.isArray(c.wonders) && <div className="wonders">{(c.wonders as Array<{ n: string; u: string; f: string }>).map((w, i) => <div key={i}><b>{w.n}</b><span>{w.u}</span><p>{w.f}</p></div>)}</div>}
          {Array.isArray(c.signals) && <div><h4>What parents notice</h4>{c.signalIntro && <p className="muted" style={{ margin: "2px 0 6px" }}>{String(c.signalIntro)}</p>}
            {(c.signals as Array<{ label: string; body: string }>).map((x, i) => <p key={i} style={{ margin: "6px 0 0" }}><b>{x.label}.</b> {x.body}</p>)}</div>}
          {(tri.normal || tri.watch || tri.ask) && <div className="triage">
            {tri.normal && <div className="t-ok"><b>Usually normal</b><ul>{tri.normal.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            {tri.watch && <div className="t-watch"><b>Watch</b><ul>{tri.watch.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            {tri.ask && <div className="t-ask"><b>Ask a doctor</b><ul>{tri.ask.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}</div>}
          {Array.isArray(c.nurture) && <div><h4>How to nurture</h4>{(c.nurture as Array<{ title?: string; body?: string } | string>).map((n, i) => <p key={i} style={{ margin: "6px 0 0" }}>{typeof n === "string" ? n : <><b>{n.title}.</b> {n.body}</>}</p>)}</div>}
          {Array.isArray(c.flags) && <div className="safety"><b>Get help quickly</b>{(c.flags as Array<{ title: string; body: string }>).map((f, i) => <p key={i} style={{ margin: "6px 0 0" }}><b>{f.title}.</b> {f.body}</p>)}</div>}
          {Array.isArray(c.keep) && <div className="part takeaway"><div className="eyebrow">Keep in mind</div><ul style={{ margin: 0, paddingLeft: 18 }}>{(c.keep as string[]).map((k, i) => <li key={i}>{k}</li>)}</ul></div>}
          {bands.length > 1 && <details className="more"><summary>Other ages</summary>{bands.filter((x) => x.id !== band && tl[x.id]).map((x) => <p key={x.id}><b>{x.label} · {x.note}: {tl[x.id]!.title}.</b> {tl[x.id]!.body}</p>)}</details>}
        </>;
      })()}
      {Array.isArray(c.sources) && c.sources.length > 0 && <div><h4>Sources</h4><ul style={{ margin: "0 0 4px", paddingLeft: 18 }}>{(c.sources as Array<{ title: string; url?: string | null }>).map((x, i) => <li key={i}>{x.url ? <a className="link" href={x.url} target="_blank" rel="noreferrer">{x.title}</a> : x.title}</li>)}</ul></div>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}><a className="link" href={it.url} target="_blank" rel="noreferrer">Open in SKIDS Atlas ↗</a>{it.type !== "practice" && it.pdfUrl && <a className="link" href={it.pdfUrl} target="_blank" rel="noreferrer">Printable sheet ↗</a>}</div>
      <p className="muted" style={{ margin: 0 }}>Parent education from SKIDS. Please consult a SKIDS clinician for advice specific to your child.</p>
    </div>
  </>;
}

// Profile: who this is, updates (the bell), and the SKIDS Visa.
type OnJoin = ((type: string) => void) | null;
