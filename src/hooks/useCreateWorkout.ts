import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useToast } from '../context/appState.tsx';
import { createDraftWorkout } from '../db/repository.ts';
import { errorMessage } from '../lib/errors.ts';

export function useCreateWorkout() {
  const navigate = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);

  async function create(date: string) {
    if (creating) return;
    setCreating(true);
    try {
      const workout = await createDraftWorkout(date);
      navigate(`/workout/${workout.id}`);
    } catch (error) {
      toast(errorMessage(error, 'Could not start the workout.'));
      setCreating(false);
    }
  }

  return { create, creating };
}
