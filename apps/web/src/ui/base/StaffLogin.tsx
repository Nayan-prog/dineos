import { Login } from './_impl/auth/Auth';

/** Sign in for waiter and chef (phone + PIN) */
export default function StaffLogin() { return <Login kind="staff" />; }
