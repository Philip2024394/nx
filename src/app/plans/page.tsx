/**
 * /plans — permanent redirect to /packages.
 *
 * The packages hub (/packages) is the single public entry point for
 * shop activation and the translator add-on. /plans is retained as a
 * redirect so existing links (landing footer history, bookmarks,
 * external references) continue to work. Owner-sealed 2026-12-19.
 */
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function PlansPage(): never {
  redirect('/packages');
}
