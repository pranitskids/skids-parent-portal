import { useEffect, useState } from "react";
import type { BlogArticle, BlogCard, BlogFeed } from "../../../api/types";
import "./parent.css";

/** SKIDS education articles: picked for the child's released findings, a daily read, and the newest posts. */
export function ParentReadsSection({ childId, childName, loadFeed, loadArticle }: {
  childId: string;
  childName: string;
  loadFeed: () => Promise<BlogFeed>;
  loadArticle: (id: string) => Promise<BlogArticle>;
}) {
  const [feed, setFeed] = useState<BlogFeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setFeed(null);
    setFailed(false);
    setOpenId(null);
    loadFeed().then(
      (f) => { if (active) setFeed(f); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [childId, attempt, loadFeed]);

  if (openId) {
    return <div className="leap-parent"><BlogReader id={openId} back={() => setOpenId(null)} loadArticle={loadArticle} /></div>;
  }
  const empty = feed && !feed.today && feed.forChild.length === 0 && feed.latest.length === 0;
  if (empty) return null;
  return (
    <div className="leap-parent" aria-busy={!feed && !failed}>
      {failed ? (
        <div className="card">Couldn't load reads. <button className="link" onClick={() => setAttempt((n) => n + 1)}>Try again</button></div>
      ) : !feed ? (
        <div className="center">Loading reads…</div>
      ) : (
        <>
          {feed.forChild.length > 0 && <section className="block"><h3 className="bt">Picked for {childName}</h3>{feed.forChild.map((x) => <BlogTile key={x.id} x={x} onOpen={() => setOpenId(x.id)} />)}</section>}
          {feed.today && <section className="block"><h3 className="bt">Today's read</h3><BlogTile x={feed.today} big onOpen={() => setOpenId(feed.today!.id)} /></section>}
          {feed.latest.length > 0 && <section className="block"><h3 className="bt">New from SKIDS</h3><div className="rail">{feed.latest.map((x) => <BlogTile key={x.id} x={x} onOpen={() => setOpenId(x.id)} />)}</div></section>}
        </>
      )}
    </div>
  );
}

function BlogTile({ x, onOpen, big }: { x: BlogCard; onOpen: () => void; big?: boolean }) {
  return <button type="button" className={big ? "blog big" : "blog"} onClick={onOpen}>
    {x.thumb ? <img src={x.thumb} alt="" loading="lazy" /> : <div className="thumb" />}
    <div>{x.why && <span className="why">{x.why}</span>}<b>{x.title}</b><small>{[x.category, `${x.minutes} min read`].filter(Boolean).join(" · ")}</small></div>
  </button>;
}

function BlogReader({ id, back, loadArticle }: { id: string; back: () => void; loadArticle: (id: string) => Promise<BlogArticle> }) {
  const [a, setA] = useState<BlogArticle | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setErr(null);
    loadArticle(id).then(
      (article) => { if (active) setA(article); },
      (e: Error) => { if (active) setErr(e.message); },
    );
    return () => { active = false; };
  }, [id, loadArticle]);
  if (err) return <><button type="button" className="link" onClick={back}>← Back</button><div className="card">{err}</div></>;
  if (!a) return <div className="center">Opening…</div>;
  return <>
    <button type="button" className="link" onClick={back}>← Back</button>
    <article className="card reader article">
      {a.thumb && <img src={a.thumb} alt="" />}
      <span className="kind k-story">{a.category ?? "SKIDS"} · {a.minutes} min read</span>
      <h3>{a.title}</h3>
      {a.paragraphs.map((p, i) => p.startsWith("## ") ? <h4 key={i}>{p.slice(3)}</h4> : <p key={i}>{p}</p>)}
      <p className="muted">From the SKIDS team. Parent education, not medical advice for your child; please consult a SKIDS clinician.</p>
    </article>
  </>;
}
