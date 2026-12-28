import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const site = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const section = site.slice(site.indexOf('async function pgArticles()'), site.indexOf('async function pgArticle(id)'));

test('article search and sort controls are accessible and client-side', () => {
  assert.match(section, /id="articleSearch" type="search" aria-label="Search articles"/);
  assert.match(section, /id="articleSort" aria-label="Sort articles"/);
  assert.match(section, /id="articleResultCount" aria-live="polite"/);
  assert.match(section, /addEventListener\('input'/);
  assert.match(section, /addEventListener\('change'/);
  assert.match(section, /\.toLowerCase\(\)\.includes\(q\)/);
  assert.match(section, /sort==='discussed'/);
  assert.match(section, /sort==='az'/);
});

test('search, sort and category changes reset pagination and retain bounded pages', () => {
  assert.match(section, /e=>\{q=e\.target\.value\.trim\(\)\.toLowerCase\(\);draw\(1\)\}/);
  assert.match(section, /e=>\{sort=e\.target\.value;draw\(1\)\}/);
  assert.match(section, /k=e\.dataset\.k;draw\(1\)/);
  assert.match(section, /L\.slice\(\(pg-1\)\*12,pg\*12\)/);
});

test('comment counts stay aligned with every article in the result list', () => {
  assert.match(section, /N=await Promise\.all\(A\.map\(cnt\)\)/);
  assert.doesNotMatch(section, /A\.slice\(0,12\)\.map\(cnt\)/);
});


const tools = site.slice(site.indexOf('async function pgTools(){'), site.indexOf('function route(){'));

test('anime utility hub is reachable from primary navigation and route dispatch', () => {
  assert.match(site, /<a href="#\/tools">Tools<\/a>/);
  assert.match(site, /tools:pgTools/);
  assert.match(tools, /Release calendar/);
  assert.match(tools, /Watch tracker/);
  assert.match(tools, /Vibe finder/);
});

test('watch tracker is guest-first, bounded and keeps progress summaries synchronized', () => {
  assert.match(tools, /marimoblog\.watch\.v1/);
  assert.match(tools, /localStorage\.getItem/);
  assert.match(tools, /MarimoBlog does not receive them/);
  assert.match(tools, /Number\(v\.watched\)\|\|0/);
  assert.match(tools, /localStorage\.setItem/);
  assert.match(tools, /slice\(0,100\)/);
  assert.match(tools, /https:\/\/graphql\.anilist\.co/);
  assert.match(tools, /id="trackerStats"/);
  assert.match(tools, /st\.innerHTML/);
  assert.doesNotMatch(tools, /\/api\/login|ADMIN_PASSWORD|STUDIO_DB/);
});

test('release schedule converts AniList timestamps using the visitor local timezone', () => {
  assert.match(tools, /new Date\(Number\(a\.airingAt\)\*1000\)/);
  assert.match(tools, /toLocaleTimeString\(\[\],\{hour:'numeric',minute:'2-digit'\}\)/);
  assert.match(tools, /toLocaleDateString/);
});

test('vibe finder uses non-spoiler AniList tags and genre metadata', () => {
  assert.match(tools, /!x\.isMediaSpoiler/);
  assert.match(tools, /psychological/);
  assert.match(tools, /iyashikei/);
  assert.match(tools, /overpowered/);
});


test('filler guide uses the public FillerLists API and credits its share-alike data license', () => {
  assert.match(tools, /https:\/\/fillerlists\.com\/api\/v1\/shows/);
  assert.match(tools, /api\/v1\/shows\/'\+encodeURIComponent\(selected\.show\)/);
  assert.match(tools, /CC BY-SA 4\.0/);
  assert.match(tools, /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  assert.match(tools, /Manga canon/);
  assert.match(tools, /Mixed canon/);
  assert.match(tools, /Anime canon/);
  assert.match(tools, /Unconfirmed/);
});

test('filler guide paginates episode records and stores checklist progress locally', () => {
  assert.match(tools, /pageSize=100/);
  assert.match(tools, /matchedCount/);
  assert.match(tools, /marimoblog\.filler\.v1/);
  assert.match(tools, /localStorage\.getItem/);
  assert.match(tools, /localStorage\.setItem/);
  assert.match(tools, /data-episode/);
  assert.match(tools, /selected\.show/);
});

test('regional streaming lookup hands off to country-specific JustWatch results without inventing availability', () => {
  assert.match(tools, /https:\/\/www\.justwatch\.com\/'\+region\+'\/search\?q=/);
  assert.match(tools, /United States/);
  assert.match(tools, /India/);
  assert.match(tools, /Availability is not stored or represented as verified by MarimoBlog/);
  assert.match(tools, /JustWatch/);
  assert.doesNotMatch(tools, /streaming provider available|available on Crunchyroll|available on Netflix/i);
});


test('article spoiler sections use an explicit episode threshold and default to hidden', () => {
  const article = site.slice(site.indexOf('function renderMarkdown(body)'), site.indexOf('async function pgArticle(id)'));
  const reader = site.slice(site.indexOf('async function pgArticle(id)'), site.indexOf('async function pgAnime(id)'));
  assert.match(article, /:::spoiler\\s\+episode=/);
  assert.match(article, /class="spoiler-block" data-spoiler-episode=/);
  assert.match(reader, /spoilerProgress/);
  assert.match(reader, /block\.hidden=!unlocked/);
  assert.match(reader, /marimoblog\.spoilers\.v1:/);
  assert.match(reader, /replace\(\/\^:::spoiler/);
});

test('release calendar exports the selected airing to Google Calendar with an editable placeholder duration', () => {
  assert.match(tools, /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  assert.match(tools, /30\*60\*1000/);
  assert.match(tools, /placeholder; adjust it in Google Calendar/);
  assert.match(tools, /target="_blank" rel="noopener noreferrer"/);
});
