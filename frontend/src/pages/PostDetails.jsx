import { useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import CommentThread from '../components/CommentThread.jsx';
import Loadable from '../components/Loadable.jsx';
import { RailFooter, SuggestedUsersWidget } from '../components/RailWidgets.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { postsApi } from '../services/endpoints.js';

export default function PostDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(() => postsApi.get(id), [id]);
  const post = data?.post;

  // Count a view once per mount (fire-and-forget).
  useEffect(() => { postsApi.view(id).catch(() => {}); }, [id]);

  const rail = (
    <>
      <SuggestedUsersWidget />
      <RailFooter />
    </>
  );

  return (
    <Page title="Post" rail={rail} titleExtra={<button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} style={{ marginLeft: 12 }}>← Back</button>}>
      <Loadable loading={loading} error={error} onRetry={reload} emptyIcon="search" emptyTitle="Post not found" emptyText={<Link to="/" className="tag">Back to home</Link>}>
        {post && (
          <>
            <PostCard post={post} detail onDelete={() => navigate('/')} />
            <div className="card card-pad mt-16">
              <h3 style={{ fontSize: 16, marginBottom: 16 }}>Comments</h3>
              <CommentThread postId={post._id} />
            </div>
          </>
        )}
      </Loadable>
    </Page>
  );
}
