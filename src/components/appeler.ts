import { unstable_rethrow } from "next/navigation";

// The reply may be all that was lost: the message does not say that nothing was saved.
const ECHEC = "La demande n’a pas abouti. Vérifiez la connexion, puis réessayez. Si la modification a quand même été faite, elle apparaîtra en rechargeant la page.";

/**
 * Calls a server action from the screen. A failure becomes a message: left alone,
 * it replaces the page by the error screen and everything typed is lost.
 */
export async function appeler<T>(action: () => Promise<T>): Promise<T | { erreur: string }> {
  try {
    return await action();
  } catch (erreur) {
    unstable_rethrow(erreur); // redirect() of Next.js
    return { erreur: ECHEC };
  }
}
