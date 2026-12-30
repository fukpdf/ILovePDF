// Keeps PDF bookmarks across merge/split. qpdf drops them when pages are copied,
// so they are read from each source and written back into the result.
// `call(args)` runs qpdf, `q` is the loaded module. Failures leave the result as it was.
(()=>{
  const json=(q,call,path,keys,obj)=>{call([path,'--json=2',...keys.map(k=>'--json-key='+k),...(obj?['--json-object='+obj]:[]),'/bm.json']);
    const out=JSON.parse(q.FS.readFile('/bm.json',{encoding:'utf8'}));q.FS.unlink('/bm.json');return out};
  // Source tree -> {title, page (0-based in the source), view, open, kids}
  self.readBookmarks=(q,call,path)=>{try{
    const walk=list=>list.map(o=>({title:o.title,open:o.open,page:o.destpageposfrom1?o.destpageposfrom1-1:null,
      view:Array.isArray(o.dest)?o.dest.slice(1):['/Fit'],kids:walk(o.kids||[])}));
    return walk(json(q,call,path,['outlines']).outlines||[])}catch(_){return []}};
  // map: source page -> result page. Entries for removed pages go, unless a child survives.
  self.moveBookmarks=(tree,map)=>tree.flatMap(n=>{const kids=self.moveBookmarks(n.kids,map);let page=map(n.page),view=n.view;
    if(page===undefined){if(!kids.length)return [];page=kids[0].page;view=kids[0].view}
    return [{...n,page,view,kids}]});
  self.writeBookmarks=(q,call,path,tree,extra=[])=>{if(!tree.length)return;try{
    const pages=json(q,call,path,['pages']).pages.map(p=>p.object);
    const head=json(q,call,path,['qpdf'],'trailer').qpdf,root=head[1].trailer.value['/Root'];
    const [num,gen]=root.split(' '),catalog=json(q,call,path,['qpdf'],num+','+gen).qpdf[1]['obj:'+root].value;
    let id=head[0].maxobjectid;const objects={},ref=()=>`${++id} 0 R`;
    const add=(list,parent)=>{const refs=list.map(ref);let visible=0;
      list.forEach((n,i)=>{const o={'/Title':'u:'+n.title,'/Parent':parent,'/Dest':[pages[n.page],...n.view]};
        if(i)o['/Prev']=refs[i-1];if(i<list.length-1)o['/Next']=refs[i+1];
        const below=n.kids.length?add(n.kids,refs[i]):null;
        if(below){o['/First']=below.first;o['/Last']=below.last;o['/Count']=n.open?below.visible:-below.visible}
        objects['obj:'+refs[i]]={value:o};visible+=1+(below&&n.open?below.visible:0)});
      return {first:refs[0],last:refs[refs.length-1],visible}};
    const outlines=ref(),top=add(tree,outlines);
    objects['obj:'+outlines]={value:{'/Type':'/Outlines','/First':top.first,'/Last':top.last,'/Count':top.visible}};
    objects['obj:'+root]={value:{...catalog,'/Outlines':outlines}};
    q.FS.writeFile('/bm-up.json',JSON.stringify({qpdf:[{...head[0],maxobjectid:id},objects]}));
    call([path,'--update-from-json=/bm-up.json','--stream-data=preserve',...extra,'/bm.pdf']);
    q.FS.unlink('/bm-up.json');q.FS.unlink(path);q.FS.rename('/bm.pdf',path)}catch(e){console.warn('bookmarks not kept: '+(e?.message||e))}};
})();
