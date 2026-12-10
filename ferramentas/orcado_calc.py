"""Lê o arquivo 'Orçado x Realizado' (aba oculta 'Base empresas' + abas visíveis) para o painel."""
import openpyxl

LINHAS = [  # (linha na base, grupo)
    ('Receita','Receitas'),('Distrato','Receitas'),
    ('Impostos','Custos e despesas'),('Terreno (compra)','Custos e despesas'),('Aprovação','Custos e despesas'),('Obra','Custos e despesas'),
    ('Comissão','Custos e despesas'),('Marketing + Plantão Vendas','Custos e despesas'),('Administrativo','Custos e despesas'),
    ('Taxa administrativa','Custos e despesas'),('Transf. entre contas','Custos e despesas'),
    ('Recuperação de despesa','Outras receitas'),('Financeiro','Resultado financeiro'),
    ('Aporte de capital grupo','Sócios e resultado'),('Aporte de sócio','Sócios e resultado'),('Retirada sócios','Sócios e resultado'),
    ('Lucro grupo','Sócios e resultado'),('Lucro a terceiros','Sócios e resultado')]

def ler(path):
    wb=openpyxl.load_workbook(path,data_only=True)
    be=wb['Base empresas']
    base={}; empresas=[]; ger={}
    for r in be.iter_rows(min_row=5,values_only=True):
        e,l,o,rz=r[0],r[1],r[2],r[3]
        if e and l:
            base.setdefault(e,{})[l]=[float(o or 0),float(rz or 0)]
            if e not in empresas: empresas.append(e)
        if r[8] and isinstance(r[9],(int,float)): ger[r[8]]=[float(r[9]),float(r[10] or 0)]
    lista=[r[6] for r in be.iter_rows(min_row=5,values_only=True) if r[6]]
    ws=wb['Orçado x Realizado']
    titulo=str(ws['D5'].value or 'Orçado').replace('Orçado','').strip()   # ex.: 'nov/26'
    # principais desvios (consolidado) e geração por empresa (como na planilha)
    desv=[];gpe=[];nota=''
    sec=None
    for row in ws.iter_rows(min_row=1,values_only=True):
        b=row[1]
        if isinstance(b,str) and b.startswith('2. Principais desvios'): sec='d'; continue
        if isinstance(b,str) and b.startswith('3. Geração líquida por empresa'): sec='g'; continue
        if sec=='d' and b and b!='Desvio' and isinstance(row[3],(int,float)): desv.append([b,float(row[3]),row[4] or ''])
        if sec=='g' and b and b!='Empresa' and isinstance(row[3],(int,float)): gpe.append([b,float(row[3]),float(row[4] or 0)])
        if sec=='g' and isinstance(b,str) and b.startswith('A obra'): nota=b
    wr=wb['Receita por empreendimento']
    rec=[]; titulo_rec=wr['B2'].value
    for row in wr.iter_rows(min_row=7,values_only=True):
        if row[1] and isinstance(row[2],(int,float)): rec.append([row[1],float(row[2]),float(row[3] or 0)])
    return dict(mes=titulo, lista=lista or empresas, linhas=LINHAS, base=base, geracao=ger, desvios=desv, geracao_empresas=gpe, nota=nota, receita_emp=rec, titulo_rec=titulo_rec)
