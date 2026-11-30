# Studio PulseCord

Le Studio ouvre un panneau latéral sans remplacer le chat. Le bouton flottant a été retiré : clique sur la mascotte, utilise les paramètres PulseCord → Studio ou `Ctrl + Alt + Maj + P` pour ouvrir et fermer le panneau.

- Vocal : participants en direct, couleur par personne, halo pendant la prise de parole et mini-fenêtre Discord toujours au premier plan. Les jeux en plein écran exclusif peuvent masquer toute fenêtre flottante ; le mode fenêtré sans bordure permet de la garder visible.
- Sons : favoris du soundboard Discord et raccourcis `Ctrl + Alt + Maj + 1` à `8`. Le mode natif conserve les permissions Discord. Le mode « Diffuser en vocal » lit les sons accessibles et les fichiers locaux vers un câble audio virtuel, comme la musique, sans appeler le soundboard Nitro.
- Messages : effets locaux sur les nouveaux messages reçus, animations de réaction, durée et type réglables. Les anciens messages et les changements de conversation ne sont pas rejoués.
- Musique : bibliothèque audio locale, commandes de lecture, volume, pochette importée et paroles LRC synchronisées. Aucun fichier n'est envoyé au registre ou à Discord.
- Profil : aperçu local, bannière HTTPS et animation. Le bouton Publier partage volontairement la carte et l'ID Discord. La clé privée reste dans le stockage Studio de cet appareil ; une clé distincte est utilisée par compte. Les cartes sont des déclarations personnalisées, pas une identité vérifiée. Le bouton de retrait supprime la publication de cet appareil.
- Compagnon : mascotte locale déplaçable, animation lors des messages de la conversation ouverte ou des mentions. Le contenu des messages n'est ni conservé ni envoyé.

Les options et les fichiers sont stockés dans la base IndexedDB `PulseCordStudio`, séparée des bases Discord. La bibliothèque est limitée à 300 Mo, 40 pistes et 24 sons. Les effets de messages sont suspendus hors focus ; la mascotte et son aperçu restent animés tant que Discord est visible et s'arrêtent quand il est masqué. La préférence système de réduction des mouvements est respectée par défaut ; elle peut être ajustée dans Messages.

Dans Musique ou Sons, clique sur « Détecter les périphériques », choisis la sortie du câble virtuel et son entrée côté Discord, puis active la diffusion vocale avant de lancer la lecture. Avec Voicemeeter, utilise « Voicemeeter Input » en sortie et « Voicemeeter Out B1 » comme micro Discord ; active B1 sur la piste virtuelle et sur celle du microphone réel dans Voicemeeter pour mélanger voix et musique. Aucun pilote n'est installé par PulseCord. La diffusion démarre toujours désactivée. L'arrêt met la lecture en pause et restaure le micro précédent si tu ne l'as pas changé manuellement. Un périphérique déconnecté arrête la diffusion et affiche une erreur.

## Chargement à chaud

`node scripts/build-studio-live.mjs` construit un module autonome qui utilise les API Vencord déjà chargées. `startStudio` remplace proprement son instance précédente : écouteurs, observateurs, fenêtres, audio, URLs Blob, styles et racines React sont libérés avant un nouveau montage.

La compilation complète intègre également Studio dans les paramètres PulseCord. `node scripts/stage-studio-update.mjs` prépare le bundle vérifié pour le prochain lancement normal sous Windows, sans arrêter ni recharger Discord. Le chargement à chaud du module utilise la session ouverte ; il ne remplace pas le processus Electron.

## Ressources

La mascotte a été créée puis détourée avec l'outil imagegen intégré. Le fichier de production est `assets/studio/companion.png`, le fichier source est `assets/studio/companion-source.png` et les prompts exacts se trouvent dans `assets/studio/companion.prompt.txt`. Le prompt de détourage est aussi intégré aux PNG et conservé par la préparation des ressources.
