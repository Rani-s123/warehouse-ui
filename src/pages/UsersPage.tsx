import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { api, ApiError } from '../api/client';
import type { Role, User } from '../api/types';
import { ROLE_LABELS, useAuth } from '../auth/AuthContext';

type Notice = { message: string; severity: 'success' | 'error' } | null;

function CreateUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (u: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('technician');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setUsername('');
      setPassword('');
      setRole('technician');
      setErrors({});
      setFormError(null);
    }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const user = await api<User>('/api/users/', { method: 'POST', body: { username: username.trim(), password, role } });
      onCreated(user);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('Could not create user.', 0);
      setErrors(apiErr.fieldErrors);
      setFormError(apiErr.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate aria-label="Create user">
        <DialogTitle>Create user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {formError && (
              <Alert severity="error" role="alert">
                {formError}
              </Alert>
            )}
            <TextField
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={!!errors.username}
              helperText={errors.username || "3-150 letters, digits, '.', '-' or '_'"}
              autoComplete="off"
              required
              autoFocus
            />
            <TextField
              label="Initial password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!errors.password}
              helperText={errors.password || 'At least 8 characters, not common or all digits'}
              autoComplete="new-password"
              required
            />
            <TextField select label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)} required>
              <MenuItem value="technician">Technician</MenuItem>
              <MenuItem value="auditor">Auditor</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            Create
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function PasswordDialog({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setPassword('');
    setError(null);
  }, [user]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    try {
      const res = await api<{ detail: string }>(`/api/users/${user.id}/password/`, { method: 'POST', body: { password } });
      onDone(res.detail);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('Could not set password.', 0);
      setError(apiErr.fieldErrors.password || apiErr.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={!!user} onClose={submitting ? undefined : onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} noValidate aria-label="Reset password">
        <DialogTitle>Set password for {user?.username}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <DialogContentText>The user's existing sessions are signed out.</DialogContentText>
            <TextField
              label="New password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!error}
              helperText={error || 'At least 8 characters'}
              autoComplete="new-password"
              autoFocus
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            Set password
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [passwordUser, setPasswordUser] = useState<User | null>(null);
  const [removeUser, setRemoveUser] = useState<User | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await api<User[]>('/api/users/'));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load users.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function update(u: User, body: Partial<Pick<User, 'role' | 'is_active'>>, success: string) {
    try {
      await api(`/api/users/${u.id}/`, { method: 'PATCH', body });
      setNotice({ message: success, severity: 'success' });
    } catch (err) {
      setNotice({ message: err instanceof ApiError ? err.message : 'Update failed.', severity: 'error' });
    }
    load();
  }

  async function confirmRemove() {
    if (!removeUser) return;
    const u = removeUser;
    setRemoveUser(null);
    try {
      await api(`/api/users/${u.id}/`, { method: 'DELETE' });
      setNotice({ message: `Access removed for ${u.username}.`, severity: 'success' });
    } catch (err) {
      setNotice({ message: err instanceof ApiError ? err.message : 'Could not remove access.', severity: 'error' });
    }
    load();
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
        <Typography variant="h5" component="h1">
          User administration
        </Typography>
        <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => setCreateOpen(true)}>
          Create user
        </Button>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Admins create auditor and technician accounts, change roles, reset passwords and remove access. Removing access
        deactivates the account and signs it out; its history is kept. Admin accounts are managed outside this screen.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Card>
        <TableContainer>
          <Table size="small" aria-label="Users">
            <TableHead>
              <TableRow>
                <TableCell>Username</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Access</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users?.map((u) => {
                const editable = u.role !== 'admin' && u.id !== me?.id;
                return (
                  <TableRow key={u.id} data-testid={`user-row-${u.username}`}>
                    <TableCell sx={{ fontWeight: 600 }}>{u.username}</TableCell>
                    <TableCell>
                      {editable ? (
                        <TextField
                          select
                          size="small"
                          value={u.role ?? ''}
                          onChange={(e) =>
                            update(u, { role: e.target.value as Role }, `${u.username} is now ${ROLE_LABELS[e.target.value as Role]}.`)
                          }
                          inputProps={{ 'aria-label': `Role for ${u.username}` }}
                          SelectProps={{ native: true }}
                        >
                          <option value="technician">Technician</option>
                          <option value="auditor">Auditor</option>
                        </TextField>
                      ) : (
                        (u.role && ROLE_LABELS[u.role]) || '—'
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={u.is_active ? 'Active' : 'Removed'}
                        color={u.is_active ? 'success' : 'default'}
                        data-testid={`user-status-${u.username}`}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} justifyContent="flex-end">
                        <Button size="small" onClick={() => setPasswordUser(u)}>
                          Reset password
                        </Button>
                        {editable &&
                          (u.is_active ? (
                            <Button size="small" color="error" onClick={() => setRemoveUser(u)}>
                              Remove access
                            </Button>
                          ) : (
                            <Button size="small" onClick={() => update(u, { is_active: true }, `Access restored for ${u.username}.`)}>
                              Restore access
                            </Button>
                          ))}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(u) => {
          setCreateOpen(false);
          setNotice({ message: `User ${u.username} created.`, severity: 'success' });
          load();
        }}
      />
      <PasswordDialog
        user={passwordUser}
        onClose={() => setPasswordUser(null)}
        onDone={(msg) => {
          setPasswordUser(null);
          setNotice({ message: msg, severity: 'success' });
        }}
      />
      <Dialog open={!!removeUser} onClose={() => setRemoveUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Remove access for {removeUser?.username}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The account is deactivated and signed out immediately. Its load/unload history is kept and access can be
            restored later.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRemoveUser(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={confirmRemove}>
            Remove access
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!notice} autoHideDuration={6000} onClose={() => setNotice(null)}>
        {notice ? (
          <Alert severity={notice.severity} variant="filled" onClose={() => setNotice(null)} data-testid="notice">
            {notice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}
