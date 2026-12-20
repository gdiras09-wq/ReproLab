// Restart after every deletion because later deletions can change earlier dependencies.
export async function minimize(steps, reproduces) {
  let kept = steps.slice();
  for (let i = 0; i < kept.length;) {
    const candidate = kept.filter((_, index) => index !== i);
    if (await reproduces(candidate)) {
      kept = candidate;
      i = 0;
    } else i++;
  }
  return kept;
}
