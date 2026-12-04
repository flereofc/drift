import googleIcon from './favicons/google-com.ico';
import duckduckgoIcon from './favicons/duckduckgo-com.ico';
import bingIcon from './favicons/bing-com.ico';
import braveIcon from './favicons/search-brave-com.png';
import ecosiaIcon from './favicons/ecosia-org.ico';
import yahooIcon from './favicons/search-yahoo-com.ico';
import startpageIcon from './favicons/startpage-com.ico';
import kagiIcon from './favicons/kagi-com.ico';

export const searchEngines = [
  {label:'Google',value:'google',searchUrl:'https://www.google.com/search?q=',icon:googleIcon},
  {label:'DuckDuckGo',value:'duckduckgo',searchUrl:'https://duckduckgo.com/?q=',icon:duckduckgoIcon},
  {label:'Bing',value:'bing',searchUrl:'https://www.bing.com/search?q=',icon:bingIcon},
  {label:'Brave Search',value:'brave',searchUrl:'https://search.brave.com/search?q=',icon:braveIcon},
  {label:'Ecosia',value:'ecosia',searchUrl:'https://www.ecosia.org/search?q=',icon:ecosiaIcon},
  {label:'Yahoo',value:'yahoo',searchUrl:'https://search.yahoo.com/search?p=',icon:yahooIcon},
  {label:'Startpage',value:'startpage',searchUrl:'https://www.startpage.com/sp/search?query=',icon:startpageIcon},
  {label:'Kagi',value:'kagi',searchUrl:'https://kagi.com/search?q=',icon:kagiIcon},
] as const;
