'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || 'helpstore';
const sqlitePath = path.resolve(process.argv[2] || 'helpstore.sqlite');
const replace = process.argv.includes('--replace');
const allowed = new Set(['helpstoreProducts','helpstoreServices','helpstoreInventory','helpstoreSales','helpstoreExpenses','helpstoreConfig','helpstoreCategories','helpstoreUsers']);

async function main(){
  if(!uri)throw new Error('Définissez MONGODB_URI avant de lancer la migration.');
  if(!fs.existsSync(sqlitePath))throw new Error('Base SQLite introuvable : '+sqlitePath);
  const sqlite=new DatabaseSync(sqlitePath,{readOnly:true});
  let entries;
  try{
    const exists=sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_data'").get();
    if(!exists)throw new Error('Cette base ne contient pas la table HelpStore app_data.');
    entries=sqlite.prepare('SELECT key,value FROM app_data').all().filter(row=>allowed.has(row.key));
    for(const row of entries)JSON.parse(row.value);
  }finally{sqlite.close();}
  if(!entries.length)throw new Error('Aucune donnée HelpStore reconnue dans cette base.');

  const client=new MongoClient(uri,{serverSelectionTimeoutMS:10000});
  try{
    await client.connect();
    const collection=client.db(databaseName).collection('app_data');
    const keys=entries.map(row=>row.key);
    const existing=await collection.find({_id:{$in:keys}},{projection:{_id:1}}).toArray();
    if(existing.length&&!replace)throw new Error('MongoDB contient déjà des données ('+existing.map(row=>row._id).join(', ')+'). Relancez avec --replace pour les remplacer.');
    for(const row of entries)await collection.updateOne({_id:row.key},{$set:{value:row.value}},{upsert:true});
    console.log(entries.length+' clés HelpStore importées dans '+databaseName+'.');
  }finally{await client.close();}
}

main().catch(error=>{console.error('Migration interrompue : '+error.message);process.exitCode=1;});
