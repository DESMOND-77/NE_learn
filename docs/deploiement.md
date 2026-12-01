# Déploiement et exploitation

Cette version bêta n'est pas une garantie de sécurité ni prête telle quelle pour une exploitation SaaS à grande échelle ou une installation critique. Prévoir une revue indépendante de sécurité et des contenus, la protection des données, la supervision et une politique de sauvegarde avant publication.

## Installation

1. Installer Node 22 récent et les dépendances avec `npm ci`.
2. Copier `.env.example` vers `.env`, définir les chemins de stockage persistants et exécuter `npm run lint:content`, `npm test`, `npm run build`.
3. Lancer `NODE_ENV=production npm start` depuis la racine ; le serveur dessert le build et l'API sur `PORT`. Placer un reverse proxy HTTPS devant lui.
4. Activer `COOKIE_SECURE=true`. Mettre `TRUST_PROXY=true` uniquement derrière **un** proxy de confiance qui supprime ou remplace les en-têtes `X-Forwarded-*` entrants et empêche l'accès direct à l'application. Sans cela, laisser `false`.
5. La CSP limite l'intégration en iframe à `FRAME_ANCESTORS` (liste séparée par des virgules, `'self'` par défaut). N'ajouter que les origines explicitement nécessaires. Utiliser des volumes persistants et des permissions de fichiers restrictives.

Le limiteur de débit est local à chaque processus, non distribué. SQLite convient à une instance modeste, pas à une architecture multi-instance distribuée. Aucune garantie de conformité réglementaire n'est implicite ; limiter l'accès aux données et définir leur durée de conservation.

## Comptes, rôles et confidentialité

Les nouvelles inscriptions créent uniquement des comptes étudiants. Pour amorcer l’administration, créer un compte puis exécuter sur l’hôte de la base : `DB_PATH=/chemin/base.sqlite npm run admin:promote -- adresse@example.org`. Le script lit l’environnement du shell, pas `.env` ; protéger l’accès au serveur et à cette commande. Un administrateur peut attribuer les rôles dans `/administration`. Un étudiant doit quitter ses groupes avant promotion ; un responsable doit supprimer ses groupes avant rétrogradation au rôle étudiant. Le dernier administrateur ne peut pas supprimer son compte.

Un enseignant ou administrateur crée ses propres groupes et partage le code d’invitation en privé ; il peut le renouveler ou retirer des membres. Le membre partage son nom, son e-mail et l’état de réalisation des ressources affectées avec ce responsable ; le détail des scores n’est pas exposé dans le groupe. La suppression d’un compte responsable entraîne la suppression de ses groupes, affectations et appartenances ; la progression personnelle des autres membres est conservée. L’export JSON couvre profil, progression, tentatives et groupes, pas les sauvegardes ou tous les journaux. Définir une politique d’information, d’accès et de rétention, notamment pour sauvegardes et journaux.

Aucun e-mail transactionnel, contrôle de possession de l’adresse, récupération de mot de passe ou MFA n’est implémenté. Prévoir une procédure sécurisée hors application pour les comptes perdus ; ne pas promettre de réinitialisation automatique. Les quiz sont formatifs, pas des examens surveillés : une correction peut être consultée après soumission et les tentatives sont renouvelables.

## Migrations

La base SQLite est migrée au démarrage : v2 ajoute groupes, membres et affectations ; v3 permet l’affectation des quiz en conservant les affectations existantes. Une migration est transactionnelle et rejouable après interruption. Avant mise à jour, sauvegarder la base et tester la migration et la restauration sur une copie isolée. Un retour arrière du logiciel peut nécessiter la restauration d’une sauvegarde compatible ; aucune migration descendante n’est fournie. Les jetons de choix des questions d’association sont renouvelés au redémarrage : recharger le quiz ou l’examen en cours en cas d’erreur de choix expiré.

## Sauvegarde et restauration

`npm run backup` crée une copie SQLite cohérente avec `VACUUM INTO` et vérifie son intégrité. Le script lit les variables d'environnement du shell : par exemple `DB_PATH=/chemin/base.sqlite BACKUP_DIR=/chemin/sauvegardes npm run backup`. Il ne charge pas automatiquement `.env`. Automatiser les copies hors machine, leur chiffrement, leur rétention et des essais périodiques de restauration.

Pour restaurer, arrêter l'application, conserver une copie de la base courante, puis remplacer la base configurée par une sauvegarde vérifiée ; avec SQLite/WAL, traiter aussi les fichiers `-wal` et `-shm` de l'ancienne base uniquement après l'arrêt complet, avant de redémarrer. Vérifier la connexion et les données restaurées sur une instance isolée. Sauvegarder séparément les contenus et la configuration nécessaires, sans exposer les secrets.
