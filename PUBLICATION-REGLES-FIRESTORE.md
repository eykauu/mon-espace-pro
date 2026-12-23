# Publier les règles de sécurité Firestore — pas à pas

**Pourquoi :** aujourd'hui, personne ne peut vérifier qui a le droit de lire/écrire quoi dans la base du site. Le fichier `firestore.rules` (à la racine du projet) décrit les droits voulus, mais il ne devient actif qu'une fois publié dans la console Firebase. **Tant qu'il n'est pas publié, les anciennes règles restent en place.**

**Modèle appliqué (validé par Maxime le 2026-12-23) :**
- **Admin (Maxime)** : publie les plannings partagés et la bible technique, gère les invitations.
- **Utilisateurs/employés** : chacun dépose ses propres fiches de paye et documents privés dans son espace (`users/{son uid}/…`) — écriture libre chez soi, rien ailleurs.
- **Commun** (plannings, bible) : lecture pour tous les membres connectés, écriture admin seulement.
- **Fichiers privés** : invisibles pour tout le monde sauf leur propriétaire — même l'admin ne peut pas les lire via les règles.
- Le rôle « admin » ne peut pas être obtenu depuis le site : seul un réglage manuel dans la console (étape 3) le donne.

## Étape 1 — Ouvrir la console

1. Aller sur https://console.firebase.google.com et se connecter avec le compte Google propriétaire du projet.
2. Ouvrir le projet **monespacepro-7d60b**.
3. Menu de gauche : **Firestore Database**, puis onglet **Règles**.

## Étape 2 — Publier les règles

1. Tout sélectionner dans l'éditeur de règles et supprimer.
2. Ouvrir le fichier `firestore.rules` du projet (dépôt GitHub `eykauu/mon-espace-pro`, ou dossier Drive « Mon Espace Pro »), copier **tout** son contenu et le coller dans l'éditeur.
3. Cliquer **Publier**. La console signale les erreurs de syntaxe éventuelles avant publication : si erreur, ne pas forcer — noter le message et prévenir Muse.

## Étape 3 — Vérifier les rôles des profils existants

1. Dans **Firestore Database → Données**, ouvrir la collection `users`.
2. Ouvrir le document de **Maxime** : le champ `role` doit valoir `admin`. S'il vaut `user` ou n'existe pas, le modifier à la main : `role` = `admin` (chaîne).
3. Pour chaque autre membre : `role` doit valoir `user`. Ne jamais mettre `admin` à quelqu'un d'autre depuis le site — uniquement ici, à la main, en connaissance de cause.

## Étape 4 — Tester (5 minutes, sur l'iPhone)

1. Se connecter au site avec le compte de Maxime : tout doit fonctionner (pointages, bulletins, publication d'un planning de test puis suppression de ce test).
2. Si un second compte membre existe : se connecter avec, vérifier qu'il voit les plannings et la bible, qu'il peut déposer **son** bulletin, et qu'il ne voit **aucun** bouton de publication/gestion (et que même en insistant, l'enregistrement d'un planning commun est refusé).
3. Vérifier l'inscription d'un nouveau membre avec un code d'invitation de test (l'admin crée un code, le membre s'inscrit, le code passe « utilisé »).

**Si quelque chose casse après publication :** la console garde l'historique des versions des règles (onglet Règles → anciennes versions) : republier la version précédente fait revenir en arrière immédiatement. Prévenir ensuite Muse avec le message d'erreur affiché par le site.

## Étape 5 (séparée, §1.3 de l'analyse) — Restreindre la clé EmailJS

Dans le tableau de bord https://dashboard.emailjs.com : ouvrir le service utilisé par le site, restreindre l'usage de la clé publique aux domaines `eykauu.github.io` et au futur domaine du site, et vérifier que le modèle d'e-mail force le destinataire (le signalement de bug) plutôt que de faire confiance à l'adresse envoyée par le navigateur.

## À ne jamais faire

- Ne jamais supprimer un planning, un document de la bible ou un fichier privé **directement dans la console** : ses morceaux (chunks) resteraient orphelins et stockés pour rien. Toujours supprimer depuis le site.
- Ne jamais modifier les règles « vite fait » dans la console sans reporter le changement dans `firestore.rules` du projet.
