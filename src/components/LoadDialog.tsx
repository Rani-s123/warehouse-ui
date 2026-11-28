import { FormEvent, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { api, ApiError } from '../api/client';
import type { Pallet } from '../api/types';

interface Props {
  open: boolean;
  freeLocations: string[];
  initialDestination: string | null;
  onClose: () => void;
  onLoaded: (pallet: Pallet, message: string) => void;
  onStateChanged: () => void;
}

const EMPTY = { pallet_number: '', barcode: '', item_name: '', quantity: '', destination: '' };
type Fields = typeof EMPTY;

function validate(f: Fields): Partial<Fields> {
  const errors: Partial<Fields> = {};
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(f.pallet_number.trim()))
    errors.pallet_number = "Required: 1-32 letters, digits, '-' or '_'.";
  if (!/^[A-Za-z0-9._-]{4,64}$/.test(f.barcode.trim())) errors.barcode = "Required: 4-64 letters, digits, '.', '-' or '_'.";
  if (!f.item_name.trim()) errors.item_name = 'Required.';
  else if (f.item_name.trim().length > 100) errors.item_name = 'At most 100 characters.';
  const qty = Number(f.quantity);
  if (!/^\d+$/.test(f.quantity.trim()) || qty < 1 || qty > 100000) errors.quantity = 'Whole number from 1 to 100000.';
  if (!f.destination) errors.destination = 'Choose a free storage location.';
  return errors;
}

export default function LoadDialog({ open, freeLocations, initialDestination, onClose, onLoaded, onStateChanged }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Fields>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      const dest = initialDestination && freeLocations.includes(initialDestination) ? initialDestination : '';
      setFields({ ...EMPTY, destination: dest });
      setErrors({});
      setFormError(null);
    }
    // Only reset when the dialog opens, not when polling refreshes the free list.
  }, [open]);

  const set = (key: keyof Fields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  // A destination taken by someone else while the dialog is open stays visible but flagged.
  const destinationGone = fields.destination !== '' && !freeLocations.includes(fields.destination);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const clientErrors = validate(fields);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) {
      setFormError('Please correct the highlighted fields.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await api<{ message: string; pallet: Pallet }>('/api/stock/load/', {
        method: 'POST',
        body: {
          pallet_number: fields.pallet_number.trim(),
          barcode: fields.barcode.trim(),
          item_name: fields.item_name.trim(),
          quantity: Number(fields.quantity),
          destination: fields.destination,
        },
      });
      onLoaded(res.pallet, res.message);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError('Load failed.', 0);
      setFormError(`Load failed: ${apiErr.message}`);
      setErrors(apiErr.fieldErrors as Partial<Fields>);
      if (apiErr.status === 409) onStateChanged();
    } finally {
      setSubmitting(false);
    }
  }

  const options = destinationGone ? [fields.destination, ...freeLocations] : freeLocations;

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <form onSubmit={submit} noValidate aria-label="Load pallet">
        <DialogTitle>Load pallet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="info" variant="outlined">
              The pallet is palletized at transfer point A1 and the shuttle moves it to the destination.
            </Alert>
            {formError && (
              <Alert severity="error" role="alert" data-testid="load-error">
                {formError}
              </Alert>
            )}
            {freeLocations.length === 0 && <Alert severity="warning">The warehouse is full: no free storage location.</Alert>}
            <TextField
              label="Pallet number"
              value={fields.pallet_number}
              onChange={set('pallet_number')}
              error={!!errors.pallet_number}
              helperText={errors.pallet_number || 'Unique among pallets in stock, e.g. PLT-2001'}
              inputProps={{ maxLength: 32, 'data-testid': 'load-pallet-number' }}
              required
              autoFocus
            />
            <TextField
              label="Barcode"
              value={fields.barcode}
              onChange={set('barcode')}
              error={!!errors.barcode}
              helperText={errors.barcode || 'Unique among pallets in stock'}
              inputProps={{ maxLength: 64, 'data-testid': 'load-barcode' }}
              required
            />
            <TextField
              label="Item / product name"
              value={fields.item_name}
              onChange={set('item_name')}
              error={!!errors.item_name}
              helperText={errors.item_name}
              inputProps={{ maxLength: 100, 'data-testid': 'load-item-name' }}
              required
            />
            <TextField
              label="Quantity"
              type="number"
              value={fields.quantity}
              onChange={set('quantity')}
              error={!!errors.quantity}
              helperText={errors.quantity || '1 – 100000 units'}
              inputProps={{ min: 1, max: 100000, step: 1, inputMode: 'numeric', 'data-testid': 'load-quantity' }}
              required
            />
            <TextField
              select
              label="Destination storage location"
              value={fields.destination}
              onChange={set('destination')}
              error={!!errors.destination || destinationGone}
              helperText={
                errors.destination ||
                (destinationGone ? `${fields.destination} was just taken. Choose another location.` : `${freeLocations.length} free`)
              }
              SelectProps={{ native: true }}
              inputProps={{ 'data-testid': 'load-destination' }}
              InputLabelProps={{ shrink: true }}
              required
            >
              <option value="">Select…</option>
              {options.map((code) => (
                <option key={code} value={code}>
                  {code}
                  {code === fields.destination && destinationGone ? ' (occupied)' : ''}
                </option>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting || freeLocations.length === 0}>
            {submitting ? 'Loading…' : 'Load pallet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
