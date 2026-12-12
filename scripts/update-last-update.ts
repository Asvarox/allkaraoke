import { readFileSync, writeFileSync } from 'fs';
import * as process from 'process';

import { MusicBrainzApi } from 'musicbrainz-api';

import { Song } from '~/interfaces';

import songIndex from '../public/songs/index.json';
import convertSongToTxt from '../src/modules/songs/utils/convert-song-to-txt';
import convertTxtToSong from '../src/modules/songs/utils/convert-txt-to-song';

const foundOrigins: Record<string, string> = {};
const files = process.argv.slice(2);
console.log(files);

(async () => {
  for (const file of files) {
    try {
      if (!file.endsWith('.txt')) continue;

      const contents = readFileSync(file, 'utf-8');
      const data = convertTxtToSong(contents);

      data.tracks.forEach((track) => {
        track.sections.forEach((section) => {
          if ('notes' in section) {
            section.notes.forEach((note) => {
              note.lyrics = note.lyrics?.replaceAll(/\\+"/g, '"');
            });
          }
        });
      });

      try {
        await updateLastUpdate(data);
      } catch (error) {
        console.error(`Error updating last update for ${file}: ${error}`);
      }
      try {
        await updateArtistOrigin(data);
      } catch (error) {
        console.error(`Error updating artist origin for ${file}: ${error}`);
      }
      try {
        await setSongShortId(data);
      } catch (error) {
        console.error(`Error updating song short ID for ${file}: ${error}`);
      }

      writeFileSync(file, convertSongToTxt(data), 'utf-8');
    } catch (error) {
      console.error(`Error processing ${file}: ${error}`);
    }
  }
})();

async function updateLastUpdate(song: Song) {
  const updateDate = new Date().toISOString();
  song.lastUpdate = updateDate;
}

const mbApi = new MusicBrainzApi({
  botAccount: {},
  appName: 'Olkaraoke',
  appVersion: '0.1.0',
  appContactInfo: 'tatarczyk.aleksander@gmail.com',
  // As in 0.11.0: up to 3 attempts of 20 s each; 2.x has no deadline by default
  requestTimeout: 20_000,
  retryLimit: 3,
});

async function updateArtistOrigin(song: Song) {
  if (song.artistOrigin) return;
  const existingSong = songIndex.find((songFromIndex) => songFromIndex.artist === song.artist);
  if (foundOrigins[song.artist]) {
    song.artistOrigin = foundOrigins[song.artist];
  } else if (existingSong?.artistOrigin) {
    song.artistOrigin = existingSong.artistOrigin;
  } else {
    console.log(`Looking for ${song.artist} origin`);
    const externalData = await mbApi.search('artist', {
      query: `"${song.artist}"`,
    });
    if (externalData.count > 0) {
      song.artistOrigin = externalData.artists[0].country ?? undefined;
      foundOrigins[song.artist] = song.artistOrigin!;
    }
  }
}

let maxId = songIndex.reduce((max, song) => Math.max(max, song.shortId ?? 0), songIndex[0]?.shortId ?? 0);

function setSongShortId(song: Song) {
  if (!song.shortId || song.shortId <= 0) {
    console.log(`Setting shortId for ${song.id} from ${song.shortId} to ${++maxId}`);
    song.shortId = maxId;
  }
}
