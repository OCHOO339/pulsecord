# PulseCord
<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
Les utilisateurs de Discord sur ordinateur, en particulier pendant les jeux, les appels et les streams.

## Product Purpose
Personnaliser Discord avec des extensions locales, des fonctions vocales et une interface PulseCord cohérente.

## Operating Context
Interface React injectée dans Discord Electron ; Windows, Linux Flatpak et macOS. Les modifications de cette session doivent être chargées sans fermer ou recharger la session Discord ouverte.

## Capabilities and Constraints
Le Studio demandé regroupe mini-fenêtre vocale flottante, soundboard et favoris, effets locaux sur les messages, présentation vocale, lecteur musical avec pochettes et paroles, cartes de profil partagées entre clients PulseCord et compagnon local. Les fichiers audio restent locaux ; les cartes sont publiées seulement sur action explicite. Les permissions Discord restent applicables. À la demande de l'utilisateur, musique et sons peuvent être diffusés via un câble audio virtuel déjà installé, après activation explicite ; le mode local reste le défaut et l'ancien micro est restauré à l'arrêt. La mascotte flottante et son aperçu sont animés tant que Discord est visible. Les performances en arrière-plan et la libération des ressources font partie du fonctionnement.

## Brand Commitments
Nom PulseCord, logo fourni par l'utilisateur, noir et jaune, police Cause. Le maintien de ce style a été confirmé pour les nouvelles fonctions.

## Evidence on Hand
Interface existante dans index.tsx et style.css ; logo et bannière dans assets. Registre communautaire existant dans services/community-registry.

## Product Principles
- Garder la conversation, le vocal et la session ouverte opérationnels.
- Présenter l'état réel des fonctions et leurs erreurs.
- Séparer les données locales des informations que l'utilisateur choisit de publier.
- Préserver l'identité visuelle existante.
