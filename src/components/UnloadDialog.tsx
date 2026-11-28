import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { api, ApiError } from '../api/client';
import type { Pallet } from '../api/types';

interface Props {
  pallet: Pallet | null;
  onClose: () => void;
  onDone: (message: string, severity: 'success' | 'error') => void;
}

export default function UnloadDialog({ pallet, onClose, onDone }: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!pallet) return;
    setSubmitting(true);
    setError(null);
    try {
      // pallet_id guards against unloading a different pallet than the one shown.
      const res = await api<{ message: string }>('/api/stock/unload/', {
        method: 'POST',
        body: { location: pallet.location, pallet_id: pallet.id },
      });
      onDone(res.message, 'success');
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('Unload failed.', 0);
      if (apiErr.status === 409) onDone(`Unload failed: ${apiErr.message}`, 'error');
      else setError(`Unload failed: ${apiErr.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={!!pallet} onClose={submitting ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Unload {pallet?.location}?</DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <DialogContentText>
          The shuttle returns pallet <strong>{pallet?.pallet_number}</strong> ({pallet?.item_name}, qty {pallet?.quantity})
          from {pallet?.location} to transfer point A1. It then leaves warehouse stock. This cannot be undone.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={confirm} color="error" variant="contained" disabled={submitting}>
          {submitting ? 'Unloading…' : 'Confirm unload'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
