export function batchSize(theme,remaining){
 if(!(remaining>=1))throw Error('empty draw budget');
 return theme||remaining<10?1:10;
}
