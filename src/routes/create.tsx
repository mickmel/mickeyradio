import {createFileRoute,Link} from '@tanstack/react-router';
import {radioHead} from '@/lib/radio';
export const Route=createFileRoute('/create')({head:()=>radioHead('Create an episode'),component:Create});
function Create(){return <main className="page-content"><div className="page-heading"><div className="eyebrow">YOUR NEXT ORIGINAL</div><h1>Create an episode</h1><p>The original audio workflow is being prepared. For now, listen to the three generated development samples.</p></div><Link to="/library" className="button-primary">Listen to the samples</Link></main>;}
