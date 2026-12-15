"use server";

import { addSpendingEntry, deleteLearner, deleteSpendingEntry, endSpendingEntry, getSpending, resetLearnerProgress } from "../../lib/adminApi";

export async function resetLearnerProgressAction(userId) {
  await resetLearnerProgress(userId);
}

export async function deleteLearnerAction(userId) {
  await deleteLearner(userId);
}

// Next hides thrown messages in production, so spending returns its errors.
async function answer(request) {
  try {
    return { data: await request() };
  } catch (error) {
    if (error?.status === 422) return { error: "Check the amount and the month, then save again." };
    return { error: error?.status ? `The server answered with error ${error.status}. Try again in a few minutes.` : "The server did not answer. Try again in a few minutes." };
  }
}

export async function loadSpendingAction(refresh) {
  return answer(() => getSpending(refresh === true));
}

export async function addSpendingAction(entry) {
  return answer(() => addSpendingEntry(entry));
}

export async function endSpendingAction(entryId) {
  return answer(() => endSpendingEntry(entryId));
}

export async function removeSpendingAction(entryId) {
  return answer(() => deleteSpendingEntry(entryId));
}
