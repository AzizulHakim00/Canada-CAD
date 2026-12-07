import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [command = 'list', postId] = process.argv.slice(2);
const path = resolve(process.env.DATABASE_PATH || 'data/canada-cad.sqlite');
const validPost = /^\d+$/.test(postId ?? '');
if (command !== 'list' && (!validPost || !['remove', 'dismiss'].includes(command))) {
  console.error('Usage: npm run moderate -- list | dismiss POST_ID | remove POST_ID');
  process.exit(1);
}

const db = new DatabaseSync(path, { readOnly: command === 'list' });
db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
try {
  if (command === 'list') {
    const reports = db.prepare(`SELECT r.post_id, r.created, r.reason, reporter.handle AS reporter,
      author.handle AS author, p.body FROM reports r JOIN users reporter ON reporter.id = r.user_id
      JOIN posts p ON p.id = r.post_id LEFT JOIN users author ON author.id = p.user_id ORDER BY r.created`).all();
    process.stdout.write(JSON.stringify(reports, null, 2) + '\n');
  } else {
    const statement = command === 'dismiss'
      ? 'DELETE FROM reports WHERE post_id = ?'
      : "DELETE FROM posts WHERE id = ? AND kind = 'community'";
    const result = db.prepare(statement).run(postId);
    console.info(result.changes ? `Updated post ${postId}.` : 'No matching community post or report.');
  }
} finally {
  db.close();
}
