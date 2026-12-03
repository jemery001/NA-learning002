package com.narwal.learn.common.api;

import lombok.Data;

import java.util.List;

/** 管理端表格分页（pageNum/pageSize + total，支持跳页）；大数据遍历另走 cursor。 */
@Data
public class PageResult<T> {

    private List<T> list;
    private long total;
    private long pageNum;
    private long pageSize;

    public static <T> PageResult<T> of(List<T> list, long total, long pageNum, long pageSize) {
        PageResult<T> p = new PageResult<>();
        p.list = list;
        p.total = total;
        p.pageNum = pageNum;
        p.pageSize = pageSize;
        return p;
    }
}
