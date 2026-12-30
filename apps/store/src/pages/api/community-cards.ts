/**
 * House community cards (2026-12-01): the cards the house keeps in the till,
 * public — the published ones, for the community pages to overlay on the
 * register's on load. GET answers `{ ok, cards }`, cached for a minute.
 */

import type { APIRoute } from 'astro';
import { accountsFrom } from '../../lib/accounts-source';
import { answerCommunityCards } from '../../lib/community-cards';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async () => answerCommunityCards(desk());
