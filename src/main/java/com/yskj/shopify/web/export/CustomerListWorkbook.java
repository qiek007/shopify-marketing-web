package com.yskj.shopify.web.export;

import com.alibaba.fastjson.JSONObject;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

import java.io.IOException;
import java.io.OutputStream;
import java.util.function.BiFunction;

/** Write text as text, including customer-supplied values beginning with '=' and long IDs. */
public final class CustomerListWorkbook {
    private CustomerListWorkbook() { }
    private static final String[] HEADERS = {"客户姓名","客户编号","邮箱","手机号（脱敏）","来源","客户标签",
            "邮件订阅状态","邮件抑制","订单数","累计消费","币种","最近购买时间（UTC）"};
    private static Sheet sheet(SXSSFWorkbook book) {
        Sheet sheet = book.createSheet("客户明细"+(book.getNumberOfSheets()+1));
        var header = sheet.createRow(0);
        int[] widths={22,38,36,21,14,35,22,14,12,18,10,29};
        for(int i=0;i<HEADERS.length;i++){
            header.createCell(i).setCellValue(HEADERS[i]);
            sheet.setColumnWidth(i,256*widths[i]);
        }
        sheet.createFreezePane(0,1);
        return sheet;
    }
    public static void write(OutputStream output,BiFunction<String,String,JSONObject> fetch) throws IOException {
        var book=new SXSSFWorkbook(100);
        try (book) {
            book.setCompressTempFiles(true);
            var sheet=sheet(book);
            String type=null,id=null;
            int index=1;
            do {
                var page=fetch.apply(type,id);
                if(page==null || page.getJSONArray("rows")==null)throw new IOException("客户数据不可用");
                var rows=page.getJSONArray("rows");
                for(int i=0;i<rows.size();i++){
                    if(index>=1048576){sheet=sheet(book);index=1;}
                    var data=rows.getJSONObject(i);
                    var row=sheet.createRow(index++);
                    String[] fields={"name","customerId","email","phone","source","tags","consent"};
                    for(int col=0;col<fields.length;col++)row.createCell(col).setCellValue(data.getString(fields[col]));
                    row.createCell(7).setCellValue(data.getBooleanValue("suppressed")?"是":"否");
                    row.createCell(8).setCellValue(data.getIntValue("orders"));
                    row.createCell(9).setCellValue(data.getDoubleValue("spent"));
                    row.createCell(10).setCellValue(data.getString("currency"));
                    row.createCell(11).setCellValue(data.getString("lastOrder"));
                }
                String next=page.getString("nextType"),nextId=page.getString("nextId");
                if((next==null)!=(nextId==null) || (next!=null && next.equals(type) && nextId.equals(id)))
                    throw new IOException("客户导出游标无效");
                type=next;
                id=nextId;
            } while(type!=null);
            book.write(output);
        } finally {
            book.dispose();
        }
    }
}
