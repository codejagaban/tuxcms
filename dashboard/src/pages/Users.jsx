import { userAPI } from '../lib/api';
import { useAuth } from '../lib/auth';
import PeopleManager from '../components/PeopleManager';
import EveryonePanel from '../components/EveryonePanel';

/**
 * The people who sign in to this site. Only a role that may manage users sees
 * this screen; the API checks the same. On the control panel, its overall
 * admin sees everyone, on the panel and on every site it manages.
 */
export default function Users() {
  const { user } = useAuth();

  if (user?.manages_deployments) {
    return <EveryonePanel meId={user.id} />;
  }

  return (
    <PeopleManager
      api={userAPI}
      meId={user?.id}
      heading={<h1 className="page-heading">Users</h1>}
      deck="The people who sign in, and what each of them may change."
    />
  );
}
