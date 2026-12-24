/** iPhone builds only: drop the other platform's section so it is not written into the app's embedded config. */
module.exports = (config) => {
  delete config.android;
  if (config.mods) delete config.mods.android;
  return config;
};
