import { useOutletContext } from 'react-router-dom';

/**
 * Page scaffold used by every screen inside MainLayout.
 *
 *   <Page title="Home" rail={<HomeRail />}>...feed...</Page>
 *
 * - Pulls the shared search bar out of the outlet context so every page's
 *   topbar has the same search.
 * - `wide` drops the max-width cap (used by grid pages like Games/Explore).
 * - `rail` renders the sticky right column; omit it for full-width pages.
 */
export default function Page({ title, rail, wide = false, noRail = false, children, titleExtra }) {
  const ctx = useOutletContext() || {};
  return (
    <>
      <div className={wide || noRail ? 'full-col' : 'feed-col'}>
        <div className="topbar">
          {title && <h1 className="page-title">{title}</h1>}
          {titleExtra}
          <div className="grow" />
          {ctx.search}
        </div>
        {children}
      </div>
      {!noRail && rail && <aside className="rail">{rail}</aside>}
    </>
  );
}
