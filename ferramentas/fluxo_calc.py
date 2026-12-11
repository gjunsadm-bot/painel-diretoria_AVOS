"""Replica a aba 'Fluxo grupo' (e a DRE derivada dela) para qualquer seleção de empreendimento."""
import datetime, re
from pyxlsb import open_workbook

low = lambda s: str(s or '').strip().lower()
def xdate(v):
    return datetime.date(1899,12,30)+datetime.timedelta(days=int(v)) if isinstance(v,(int,float)) else None

# colunas da Fluxo grupo (cabeçalho da linha 4) na ordem D..W, exceto F/G/H calculadas
COLS = [('receita','Receita'),('distrato','Distrato'),('impostos','Impostos'),('terreno','Terreno (compra)'),('aprovacao','Aprovação'),('obra','Obra'),
        ('comissao','Comissão Avos'),('marketing','Marketing + Plantão Vendas'),('adm','Administrativo'),('taxa','Taxa administrativa'),('transf','Transf. Entre contas'),
        ('recup','Recuperação de despesa'),('fin','Financeiro'),
        ('aporte_cap','Aporte de capital'),('aporte_soc','Aporte de Sócio'),('retirada','Retirada Sócios'),('lucro_grupo','Lucro grupo'),('lucro_terc','Lucro a Terceiros')]
CUSTOS = ['impostos','terreno','aprovacao','obra','comissao','marketing','adm','taxa','transf']   # col R da Fluxo grupo
LUCRO_TERC_PROJ = 0.352   # Fluxo grupo col Y a partir de nov/26: -(G × 35,2%)
TAXA_ADM_PROJ = 0.03      # aba PROJEÇÃO TAXA ADMINISTRATIVA: 3% das parcelas a vencer
OPCOES = ['BELLEVIE','VILLA NOAH','Todos Bambuzal','VICTÓRIA GARDEN','AVOS','HIRAIWA','UNA','NELSON E MARCELO','Todos']
INICIO = datetime.date(2019,1,1); FIM = datetime.date(2042,2,1); PROJ = datetime.date(2026,11,1)

def meses():
    d=INICIO; out=[]
    while d<=FIM: out.append(d); d=datetime.date(d.year+(d.month==12),d.month%12+1,1)
    return out

class Base:
    def __init__(self, path):
        self.base=[]; self.rec=[]; self.prev=[]; self.part={}; self.lista=[]; self.ind=[]
        with open_workbook(path) as wb:
            with wb.get_sheet('BASE PASSADO') as sh:
                for i,row in enumerate(sh.rows()):
                    v=[c.v for c in row]+[None]*30
                    if i==0:
                        H={low(x):j for j,x in enumerate(v) if x}
                        iD,iV,iC,iQ,iU,iDs=H['data'],H['valor'],H['categoria cash'],H['empreendimento conta'],H['grupo conta'],H['descrição']
                        continue
                    d=xdate(v[iD])
                    if d and isinstance(v[iV],(int,float)): self.base.append((d,float(v[iV]),low(v[iC]),low(v[iQ]),low(v[iU]),str(v[iDs] or '')))
            with wb.get_sheet('basecontasareceber') as sh:
                for i,row in enumerate(sh.rows()):
                    if i==0: continue
                    v=[c.v for c in row]+[None]*25
                    d=xdate(v[11])
                    if d and low(v[20])=='a vencer':
                        self.rec.append((d,float(v[19]) if isinstance(v[19],(int,float)) else 0.0,low(v[1]),low(v[23]),float(v[10]) if isinstance(v[10],(int,float)) else 0.0))
            nome_prev=[n for n in wb.sheets if low(n).startswith('previsão') and 'bambuzal' in low(n)][0]
            with wb.get_sheet(nome_prev) as sh:
                for row in sh.rows():
                    v=[c.v for c in row]+[None]*12
                    d=xdate(v[0])
                    if d and isinstance(v[1],(int,float)) and low(v[2])=='todos bambuzal': self.prev.append((d,low(v[3]),float(v[1]),1))
                    d2=xdate(v[7])
                    if d2 and isinstance(v[8],(int,float)) and low(v[9])=='todos bambuzal': self.prev.append((d2,low(v[10]),float(v[8]),2))
            self.projadm={}
            if 'PROJ. ADM' in wb.sheets:
                with wb.get_sheet('PROJ. ADM') as sh:
                    hdr=None
                    for i,row in enumerate(sh.rows()):
                        v=[c.v for c in row]+[None]*10
                        if i==0: hdr=[low(x) for x in v]; continue
                        d=xdate(v[0])
                        if not d: continue
                        for j,h in enumerate(hdr):
                            if j>0 and h and isinstance(v[j],(int,float)): self.projadm[(d.year,d.month,h)]=float(v[j])
            self.part_todos=[]
            with wb.get_sheet('lista depara') as sh:
                for i,row in enumerate(sh.rows()):
                    v=[c.v for c in row]+[None]*14
                    if i==0: continue
                    if 1<=i<=13 and v[0]: self.lista.append((str(v[0]),str(v[1])))
                    if v[4] and v[5]: self.ind.append((low(v[4]),low(v[5]),v[6] if isinstance(v[6],(int,float)) else 0.0))
                    if 2<=i<=9 and v[9]: self.part[str(v[9]).strip().upper()]=(v[10],str(v[11] or ''))
                    if 2<=i<=15 and v[9]: self.part_todos.append((str(v[9]).strip(),v[10],str(v[11] or '')))
        self.individuais=[low(a) for a,_ in self.lista[:12]]
        self.grupos_rec={r[3] for r in self.rec}

    def pct_avos(self, sel):
        p=self.part.get(sel.upper())
        if p and isinstance(p[0],(int,float)): return float(p[0])
        if sel=='Todos Bambuzal':
            vals=[float(v) for v,e in self.part.values() if isinstance(v,(int,float)) and e.upper()=='BAMBUZAL']
            return sum(vals)/len(vals) if vals else None
        if sel=='Todos': return None
        return 1.0

    def _pct_todos(self):
        vals=[float(v) for _,v,e in self.part_todos if isinstance(v,(int,float)) and e.upper()=='BAMBUZAL']
        avg=sum(vals)/len(vals) if vals else 0
        out={}
        for n,v,e in self.part_todos:
            out[low(n)]=float(v) if isinstance(v,(int,float)) else (avg if n.upper()=='BAMBUZAL' else 0.0)
        return out

    def fluxo(self, sel):
        s=low(sel)
        if sel=='Todos': fb=lambda r: True
        elif s in self.individuais: fb=lambda r: r[3]==s
        else: fb=lambda r: r[4]==s
        if sel=='Todos': fr=lambda r: True
        elif s in self.individuais: fr=lambda r: r[2]==s          # basecontasareceber col B
        else: fr=lambda r: r[3]==s                                # col X (grupo)
        agg={}
        for d,val,cat,_,_,_ in filter(fb,self.base): k=(d.year,d.month,cat); agg[k]=agg.get(k,0)+val
        av={}
        for r in filter(fr,self.rec): k=(r[0].year,r[0].month); av[k]=av.get(k,0)+r[1]
        pv={}
        if sel in ('Todos','Todos Bambuzal'):
            for d,c,val,blk in self.prev:
                col='obra' if (blk==1 and c=='obra') else 'marketing' if (blk==2 and c=='marketing + plantão vendas') else None
                if col: k=(d.year,d.month,col); pv[k]=pv.get(k,0)+val
        # projeção taxa administrativa (aba PROJEÇÃO TAXA ADMINISTRATIVA)
        tx={}
        def tsum(grp):
            o={}
            for r in self.rec:
                if r[3]==grp and r[0]>=PROJ: k=(r[0].year,r[0].month); o[k]=o.get(k,0)+r[1]   # usado só a partir do 1º mês projetado
            return o
        bel=tsum('bellevie'); tb=tsum('todos bambuzal')
        for k in set(bel)|set(tb):
            C=-bel.get(k,0)*TAXA_ADM_PROJ; H=-tb.get(k,0)*TAXA_ADM_PROJ; L=-H-C
            tx[k]={'todos':C+H+L,'bellevie':C,'todos bambuzal':H,'avos':L}.get(s,0.0)
        # Total Avos (col H)
        if sel=='Todos':
            pt=self._pct_todos(); avk={}
            for d,val,cat,q,_,_ in self.base:
                if cat in ('receita','distrato') and pt.get(q): k=(d.year,d.month); avk[k]=avk.get(k,0)+val*pt[q]
            for r in self.rec:
                if pt.get(r[2]): k=(r[0].year,r[0].month); avk[k]=avk.get(k,0)+r[4]*pt[r[2]]
            pct=None
        else:
            pct=self.pct_avos(sel); avk=None
        out=[]; saldo=0
        for d in meses():
            k2=(d.year,d.month)
            m={'m':d.strftime('%Y-%m')}
            for k,cat in COLS: m[k]=agg.get((d.year,d.month,low(cat)),0.0)
            m['avencer']=av.get(k2,0.0)
            if d>=PROJ:
                m['impostos']=-m['avencer']*0.04
            m['obra']+=-pv.get((d.year,d.month,'obra'),0.0)
            m['marketing']+=-pv.get((d.year,d.month,'marketing'),0.0)
            m['taxa']+=tx.get(k2,0.0)
            m['adm']+=self.projadm.get((d.year,d.month,'total' if sel=='Todos' else s),0.0)   # aba PROJ. ADM
            m['receitas']=m['receita']+m['distrato']+m['avencer']           # col G
            if d>=PROJ: m['lucro_terc']=-(m['receitas']*LUCRO_TERC_PROJ)     # col Y projetado
            m['avos']=(avk.get(k2,0.0) if avk is not None else (m['receitas']*pct if pct is not None else None))  # col H
            m['custos']=sum(m[k] for k in CUSTOS)                             # col R
            m['socios']=m['aporte_cap']+m['aporte_soc']+m['retirada']+m['lucro_grupo']+m['lucro_terc']  # col Z
            m['geracao']=m['receitas']+m['custos']+m['fin']+m['socios']+m['recup']   # col AA
            saldo+=m['geracao']; m['saldo']=saldo; out.append(m)
        return out, (pct if sel!='Todos' else None)

def _irr(fl):
    npv=lambda r: sum(f/(1+r)**i for i,f in enumerate(fl))
    lo,hi=-0.99,1.0
    try:
        if npv(lo)*npv(hi)>0: return None
    except ZeroDivisionError: return None
    for _ in range(200):
        mid=(lo+hi)/2
        if npv(lo)*npv(mid)<=0: hi=mid
        else: lo=mid
    return mid

def dre(B, sel):
    fl,pct=B.fluxo(sel)
    anos=list(range(2019,2027))+['2027+ (previsão)']
    yr=lambda m: int(m['m'][:4]) if int(m['m'][:4])<=2026 else '2027+ (previsão)'
    def by(key): return [sum(m[key] for m in fl if yr(m)==a)/1000 for a in anos]
    rb=by('receitas'); dis=by('distrato'); com=by('comissao'); imp=by('impostos')
    rl=[a+b+c for a,b,c in zip(rb,com,imp)]
    ob,te,ap,mk,ad,tx,rc,tr=by('obra'),by('terreno'),by('aprovacao'),by('marketing'),by('adm'),by('taxa'),by('recup'),by('transf')
    ro=[sum(x) for x in zip(rl,ob,te,ap,mk,ad,tx,rc,tr)]
    fi=by('fin'); fa=[a+b for a,b in zip(ro,fi)]
    apo=[a+b for a,b in zip(by('aporte_cap'),by('aporte_soc'))]; ret=by('retirada'); lt=by('lucro_terc'); lg=by('lucro_grupo')
    gl=[a+b+c+d+e for a,b,c,d,e in zip(fa,apo,ret,lt,lg)]
    ini=[];fin_=[];s=0
    for g in gl: ini.append(s); s+=g; fin_.append(s)
    mg=[(o/r if r else 0) for o,r in zip(ro,rb)]
    T=sum; R=T(rb)
    L=[('Receita bruta de vendas (receitas + a vencer)',rb),('(−) Distratos (já incluso na receita)',dis),('(−) Comissões de vendas',com),('(−) Impostos',imp),
       ('(=) Receita líquida',rl),('(−) Obras e infraestrutura',ob),('(−) Terreno (compra)',te),('(−) Aprovação de projetos',ap),('(−) Marketing e plantão de vendas',mk),
       ('(−) Administrativo',ad),('(±) Taxa de administração',tx),('(+) Recuperação de despesa',rc),('(±) Transferências entre contas',tr),('(=) Resultado operacional',ro),('Margem operacional',mg),('(±) Resultado financeiro',fi),
       ('(=) Fluxo antes dos sócios',fa),('(+) Aportes de terceiro',apo),('(−) Retirada de sócios',ret),('(−) Lucro distribuído a terceiros',lt),
       ('(±) Lucro grupo (intercompany)',lg),('(=) Geração de caixa líquida',gl),('Saldo de caixa inicial',ini),('Saldo de caixa final',fin_)]
    linhas=[]
    for lab,arr in L:
        tot=T(arr)
        if lab=='Margem operacional': tot=T(ro)/R if R else 0
        elif lab=='Saldo de caixa inicial': tot=0
        elif lab=='Saldo de caixa final': tot=fin_[-1]
        linhas.append(dict(lin=lab,tot=tot,pct=(tot/R if R and lab not in ('Margem operacional','Saldo de caixa inicial') else None),anos=arr))
    C=lambda lab: next(l['tot'] for l in linhas if l['lin'].startswith(lab))
    # indicadores (lista depara)
    grp=[low(a) for a,b in B.lista if low(b)==low(sel)]
    alvo=grp if grp else [low(sel)]
    if low(sel) not in alvo: alvo.append(low(sel))
    gi=lambda pat: sum(v for g,i,v in B.ind if g in alvo and i.startswith(pat.lower()))
    A10,A11,L12,L13=gi('Área líquida vendável Empreendimento'),gi('Área líquida vendável AVOS'),gi('Qdade de lotes Empreendimento'),gi('Qdade de lotes AVOS')
    dv=lambda a,b: a/b if b else 0
    C10=C('Receita bruta')*1000; C11=C('(−) Distratos')*1000; C15=C('(−) Obras')*1000
    preco=dv(C10+C11,L13); precom2=dv(preco*L13,A11)
    custo=C15; fa_t=C('(=) Fluxo antes')*1000
    # fluxo mensal antes dos sócios 2019-01..2026-12 (como na planilha: G+Q+R)
    mm=list(fl); ms=[m['receitas']+m['custos']+m['recup']+m['fin'] for m in mm]   # DRE col T: G+R+S+T, todos os meses
    acc=[];s=0
    for v in ms: s+=v; acc.append(s)
    expo=min(0,min(acc)) if acc else 0; r=_irr(ms)
    ind=[('PRODUTO',None),('Área líquida vendável – empreendimento (m²)',('n',A10)),('Área líquida vendável – AVOS (m²)',('n',A11)),('Lotes – empreendimento',('n',L12)),('Lotes – AVOS',('n',L13)),
      ('Tamanho médio do lote (m²)',('n',dv(A10,L12))),('Preço médio do lote – AVOS',('r',preco)),('Preço médio do m² – AVOS',('r',precom2)),
      ('CUSTO DE OBRA',None),('Custo de obra – empreendimento (100%)',('r',custo)),('Custo de obra por m² vendável',('r',dv(custo,A10))),('Custo de obra por lote – AVOS',('r',dv(custo,L13))),
      ('Custo de obra / VGV',('p',dv(custo,C10))),('VGV / custo de obra',('x',dv(C10,custo))),
      ('RENTABILIDADE',None),('Margem bruta (receita líq. − obra) / receita',('p',dv(C('(=) Receita líquida')+C('(−) Obras'),R))),('Margem operacional (EBITDA caixa)',('p',dv(C('(=) Resultado operacional'),R))),
      ('Margem antes dos sócios',('p',dv(C('(=) Fluxo antes'),R))),('Lucro por lote – AVOS',('r',dv(fa_t,L13))),('Lucro por m² vendável – AVOS',('r',dv(fa_t,A11))),
      ('EXPOSIÇÃO E RETORNO',None),('Meses com saldo acumulado negativo',('i',sum(1 for a in acc if a<0))),('Exposição máxima de caixa',('r',expo)),
      ('Lucro sobre exposição máxima',('p',dv(fa_t,-expo))),('TIR anualizada (fluxo antes dos sócios)',('p',(1+r)**12-1) if r is not None else ('t','n/a')),
      ('VPL a 1% a.m.',('r',sum(v/1.01**(i+1) for i,v in enumerate(ms))))]
    return dict(linhas=linhas,anos=anos,ind=[[a,b] for a,b in ind],saldo=[[m['m'],a] for m,a in zip(mm,acc)],pct=pct,
                avos_total=(sum(m['avos'] for m in fl) if pct is not None else None))

def todas(path):
    B=Base(path)
    dados={o:dre(B,o) for o in OPCOES}
    anos=dados['Todos']['anos']
    for o in OPCOES: dados[o]['anos']=None
    # receita avos por linha do Painel executivo (seleção individual = mesma regra da Fluxo grupo)
    emps=['BELLEVIE','VILLA NOAH','KOA','ALOHI','KALA','NALU','BAMBUZAL','VICTÓRIA GARDEN','HIRAIWA','UNA','NELSON E MARCELO','AVOS']
    avos={}
    def linha(fl,p):
        T=lambda k: sum(m[k] for m in fl)
        rec=T('receitas'); cus=T('custos')+T('recup')
        return dict(pct=p,avos=(sum(m['avos'] for m in fl) if all(m['avos'] is not None for m in fl) else None),receita=T('receita'),distrato=T('distrato'),avencer=T('avencer'),receitas=rec,custos=cus,
                    resultado=rec+cus,margem=((rec+cus)/rec if rec>0 else None),fin=T('fin'),aportes=T('aporte_cap')+T('aporte_soc'),retirada=T('retirada'),
                    lucro_grupo=T('lucro_grupo'),lucro_terc=T('lucro_terc'),distrib=T('lucro_grupo')+T('lucro_terc'),socios=T('socios'),geracao=T('geracao'))
    # mesmas opções da lista da DRE / Fluxo grupo (exceto "Todos", que é o total)
    for e in OPCOES[:-1]:
        fl,p=B.fluxo(e); avos[e]=linha(fl,p)
    flT,_=B.fluxo('Todos'); avos['Total do grupo']=linha(flT,None)
    # o que está no "Todos" e não cai em nenhuma opção (ex.: parcelas a vencer com empreendimento e grupo divergentes)
    T=avos['Total do grupo']; res={}
    for k,v in T.items():
        if isinstance(v,(int,float)) and k not in ('pct','margem'):
            res[k]=v-sum((x.get(k) or 0) for n,x in avos.items() if n!='Total do grupo')
    divergentes=[(r[2],r[3]) for r in B.rec if r[2] in B.individuais and r[3]!=r[2] and r[3]!='todos bambuzal' or (r[3]=='todos bambuzal' and False)]
    res.update(pct=None,margem=None,avos_dif=res.get('avos'),avos=None,
               detalhe=sorted({f"{e.upper()} no grupo {g.upper()}" for e,g in divergentes}))
    # a diferença vem de parcelas de SPEs da Bambuzal com grupo divergente: soma em "Todos Bambuzal"
    tb=avos['Todos Bambuzal']
    for k,v in res.items():
        if k!='avos_dif' and isinstance(v,(int,float)) and isinstance(tb.get(k),(int,float)): tb[k]+=v
    tb['margem']=tb['resultado']/tb['receitas'] if tb['receitas']>0 else None
    avos['_dif']={'avos_dif':res['avos_dif'],'somado_tb':res['receitas'],'detalhe':res['detalhe']}
    flt,_=B.fluxo('Todos')
    return {'opcoes':OPCOES,'anos':anos,'dados':dados}, avos, flt, {k:v[0] for k,v in B.part.items()}
