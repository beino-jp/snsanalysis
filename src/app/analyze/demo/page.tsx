import {redirect} from 'next/navigation';
// Existing bookmarks now open the real analysis screen. No rehearsal is rendered.
export default function LegacyAnalysisRedirect(){
 redirect('/analyze');
}
